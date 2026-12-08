/* ChatGPT Chat Manager – background service worker
 * Talks to ChatGPT's internal backend using your existing browser session.
 * No data ever leaves the browser. No analytics, no remote servers.
 */
'use strict';

const ORIGIN = 'https://chatgpt.com';
const API = '/backend-api';
const PAGE_LIMIT = 100;
const PROJECT_PAGE_LIMIT = 50;
const MANAGER_PORT = 'chat-manager';

class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

let tokenCache = '';
let bridgeTabId = null;
let bridgeOwned = false;
let forceBridge = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* Session / token                                                     */
/* ------------------------------------------------------------------ */

async function getToken(force = false) {
  if (tokenCache && !force) return tokenCache;
  const res = await fetch(`${ORIGIN}/api/auth/session`, {
    credentials: 'include',
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) throw new ApiError(`Could not read your ChatGPT session (HTTP ${res.status}).`, res.status);
  let data = null;
  try {
    data = await res.json();
  } catch {
    throw new ApiError('ChatGPT returned an unexpected session response. Are you signed in?', res.status);
  }
  if (!data || typeof data.accessToken !== 'string' || !data.accessToken) {
    throw new ApiError('No ChatGPT session found. Open chatgpt.com, sign in, then refresh.', 401);
  }
  tokenCache = data.accessToken;
  return tokenCache;
}

/* ------------------------------------------------------------------ */
/* Page-context fallback                                               */
/* Injected as a content script, so it runs with chatgpt.com's origin  */
/* and cookies. Used only when the service-worker fetch is blocked.    */
/* ------------------------------------------------------------------ */

function pageFetch(relPath, opts) {
  return fetch(relPath, {
    method: opts.method,
    headers: opts.headers,
    body: opts.body,
    credentials: 'include',
    cache: 'no-store',
  })
    .then(async (res) => ({ ok: res.ok, status: res.status, text: await res.text() }))
    .catch((err) => ({ error: String((err && err.message) || err) }));
}

function waitForTab(tabId, timeout) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      if (err) reject(err);
      else resolve();
    };
    const listener = (id, info) => {
      if (id === tabId && info.status === 'complete') finish();
    };
    const timer = setTimeout(() => finish(new Error('Timed out waiting for chatgpt.com to load.')), timeout);
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.get(tabId).then((tab) => {
      if (tab && tab.status === 'complete') finish();
    }).catch(() => {});
  });
}

let bridgeTask = null;

function ensureBridgeTab() {
  if (bridgeTabId != null) return Promise.resolve(bridgeTabId);
  if (bridgeTask) return bridgeTask;

  bridgeTask = (async () => {
    const tabs = await chrome.tabs.query({ url: ['https://chatgpt.com/*'] });
    const existing = tabs.find((t) => t.id != null && t.status !== 'unloaded');
    if (existing) {
      bridgeTabId = existing.id;
      bridgeOwned = false;
      return bridgeTabId;
    }

    const tab = await chrome.tabs.create({ url: `${ORIGIN}/`, active: false });
    if (!tab || tab.id == null) throw new ApiError('Could not open a tab to chatgpt.com.');
    bridgeTabId = tab.id;
    bridgeOwned = true;
    await waitForTab(tab.id, 30000);
    return tab.id;
  })().finally(() => {
    bridgeTask = null;
  });

  return bridgeTask;
}

async function executeInTab(tabId, relPath, opts) {
  const out = await chrome.scripting.executeScript({
    target: { tabId },
    func: pageFetch,
    args: [relPath, opts],
  });
  return out && out[0] ? out[0].result : null;
}

async function bridgeFetch(relPath, { method = 'GET', body = null, headers = {} } = {}) {
  const h = { accept: 'application/json', ...headers };
  if (body != null) h['content-type'] = 'application/json';
  const opts = { method, body, headers: h };

  let result;
  try {
    result = await executeInTab(await ensureBridgeTab(), relPath, opts);
  } catch (err) {
    // The tab may have been closed or reloaded – retry once with a fresh one.
    bridgeTabId = null;
    bridgeOwned = false;
    try {
      result = await executeInTab(await ensureBridgeTab(), relPath, opts);
    } catch (again) {
      throw new ApiError(`Could not reach chatgpt.com: ${(again && again.message) || again}`);
    }
  }

  if (!result) throw new ApiError('ChatGPT did not respond. Make sure chatgpt.com is open and signed in.');
  if (result.error) throw new ApiError(`Network error talking to ChatGPT: ${result.error}`);

  let parsed = null;
  let parseError = null;
  try {
    parsed = JSON.parse(result.text);
  } catch (err) {
    parseError = err;
  }

  return {
    ok: !!result.ok,
    status: result.status,
    json: async () => {
      if (parseError) {
        throw new ApiError('Unexpected response from ChatGPT. Open chatgpt.com, sign in, and retry.', result.status);
      }
      return parsed;
    },
    text: async () => result.text,
  };
}

async function closeOwnedBridge() {
  const id = bridgeTabId;
  const owned = bridgeOwned;
  bridgeTabId = null;
  bridgeOwned = false;
  if (owned && id != null) {
    try {
      await chrome.tabs.remove(id);
    } catch {
      // Already gone.
    }
  }
}

/* ------------------------------------------------------------------ */
/* Authenticated fetch                                                 */
/* ------------------------------------------------------------------ */

function rawFetch(relPath, { method, body, headers, token }) {
  const h = { accept: 'application/json', ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (body != null) h['content-type'] = 'application/json';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  return fetch(`${ORIGIN}${relPath}`, {
    method,
    headers: h,
    body,
    credentials: 'include',
    cache: 'no-store',
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
}

async function apiFetch(relPath, { method = 'GET', body = null, headers = {} } = {}) {
  if (!forceBridge) {
    try {
      const token = await getToken();
      const res = await rawFetch(relPath, { method, body, headers, token });

      if (res.status === 401) {
        const fresh = await getToken(true).catch(() => '');
        const retry = await rawFetch(relPath, { method, body, headers, token: fresh });
        if (retry.ok || retry.status === 429) return retry;
        if (retry.status === 401 || retry.status === 403 || retry.status === 0) {
          forceBridge = true;
          return bridgeFetch(relPath, { method, body, headers });
        }
        return retry;
      }

      // Cloudflare or bot checks can reject extension-origin requests.
      if (res.status === 403) {
        forceBridge = true;
        return bridgeFetch(relPath, { method, body, headers });
      }

      return res;
    } catch {
      forceBridge = true;
    }
  }
  return bridgeFetch(relPath, { method, body, headers });
}

function httpError(res, what) {
  const status = res.status;
  if (status === 401 || status === 403) {
    return new ApiError('ChatGPT did not accept your session. Open chatgpt.com, sign in, then retry.', status);
  }
  if (status === 429) {
    return new ApiError('ChatGPT is rate-limiting requests. Wait a minute, then refresh.', status);
  }
  if (status === 404 || status === 405) {
    return new ApiError(`Could not load ${what}: that ChatGPT endpoint is unavailable right now.`, status);
  }
  return new ApiError(`Could not load ${what} (HTTP ${status}).`, status);
}

async function jsonOf(res) {
  try {
    return await res.json();
  } catch {
    throw new ApiError(
      'ChatGPT returned an unexpected response. Open chatgpt.com, make sure you are signed in, then retry.',
      res.status,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Crawlers                                                            */
/* ------------------------------------------------------------------ */

function toMs(value) {
  if (value == null) return 0;
  if (typeof value === 'number') return value < 1e12 ? value * 1000 : value;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : 0;
}

function projectFromEntry(entry) {
  const gizmo = (entry && entry.gizmo && entry.gizmo.gizmo) || (entry && entry.gizmo) || entry;
  if (!gizmo || typeof gizmo !== 'object') return null;
  const id = gizmo.id || gizmo.gizmo_id;
  if (!id) return null;
  const display = gizmo.display || gizmo;
  const name =
    display.name || display.title || display.display_name || gizmo.name || gizmo.title || 'Untitled project';
  return {
    id: String(id),
    name: String(name),
    emoji: display.emoji || display.emoji_icon || null,
  };
}

async function crawlRoot({ archived, onProgress, isCancelled }) {
  const items = [];
  let offset = 0;
  let total = null;

  for (let page = 0; page < 500; page++) {
    if (isCancelled()) break;
    const qs = new URLSearchParams({
      offset: String(offset),
      limit: String(PAGE_LIMIT),
      order: 'updated',
    });
    if (archived) qs.set('is_archived', 'true');

    const res = await apiFetch(`${API}/conversations?${qs}`);
    if (!res.ok) throw httpError(res, archived ? 'archived chats' : 'chats');

    const data = await jsonOf(res);
    const batch = Array.isArray(data.items) ? data.items : [];
    items.push(...batch);
    if (typeof data.total === 'number') total = data.total;
    if (onProgress) onProgress({ done: items.length, total });

    if (!batch.length) break;
    if (total != null && items.length >= total) break;
    // If the server doesn't report a total and returned a short page, we're done.
    if (total == null && batch.length < PAGE_LIMIT) break;
    if (items.length >= 50000) break;

    offset += batch.length || PAGE_LIMIT;
    await sleep(40);
  }

  return items;
}

async function crawlProjects({ onProgress, isCancelled }) {
  const byId = new Map();
  let cursor = null;

  for (let page = 0; page < 100; page++) {
    if (isCancelled()) break;
    const qs = new URLSearchParams({ conversations_per_gizmo: '0' });
    if (cursor != null) qs.set('cursor', String(cursor));

    const res = await apiFetch(`${API}/gizmos/snorlax/sidebar?${qs}`);
    if (!res.ok) {
      // Some accounts/plans don't expose projects; degrade gracefully.
      if (res.status === 404 || res.status === 405 || res.status === 400) break;
      throw httpError(res, 'projects');
    }

    const data = await jsonOf(res);
    for (const entry of data.items || []) {
      const project = projectFromEntry(entry);
      if (project) byId.set(project.id, { ...(byId.get(project.id) || {}), ...project });
    }
    if (onProgress) onProgress({ done: byId.size, total: null });

    cursor = data.cursor != null ? data.cursor : null;
    if (cursor == null) break;
    await sleep(40);
  }

  return [...byId.values()];
}

async function createProject(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) throw new ApiError('Enter a project name.');
  if (trimmed.length > 120) throw new ApiError('Project name is too long (120 characters max).');

  const res = await apiFetch(`${API}/projects`, {
    method: 'POST',
    body: JSON.stringify({ name: trimmed, instructions: '' }),
    headers: { 'content-type': 'application/json' },
  });
  if (!res.ok) throw httpError(res, 'new project');

  const data = await jsonOf(res);
  const candidate =
    (data && data.gizmo && data.gizmo.gizmo) ||
    (data && data.gizmo) ||
    (data && data.project) ||
    data;
  const project = projectFromEntry(candidate);
  if (!project || !project.id) {
    throw new ApiError('ChatGPT created the project but returned an unexpected response.');
  }
  if (project.name === 'Untitled project') project.name = trimmed;
  return project;
}

async function crawlProjectPage(projectId, cursor) {
  const qs = new URLSearchParams({
    cursor: String(cursor == null ? '0' : cursor),
    limit: String(PROJECT_PAGE_LIMIT),
  });
  const res = await apiFetch(`${API}/gizmos/${encodeURIComponent(projectId)}/conversations?${qs}`);
  if (!res.ok) throw httpError(res, 'project chats');
  const data = await jsonOf(res);
  return {
    items: Array.isArray(data.items) ? data.items : [],
    cursor: data.cursor != null ? data.cursor : null,
  };
}

// Walks every project. If a project's newest chats already appear in the main
// list, its chats are covered there and carry a gizmo_id – so we stop after
// page one. Pinned/hidden projects are fetched in full.
async function scanProjects(projects, rootIds, { onProgress, isCancelled }) {
  const collected = new Map();
  const mapping = new Map();
  const queue = [...projects];
  let done = 0;

  async function worker() {
    while (queue.length) {
      if (isCancelled()) return;
      const project = queue.shift();
      try {
        let cursor = '0';
        let first = true;
        let page = 0;

        while (!isCancelled() && page < 200) {
          const result = await crawlProjectPage(project.id, cursor);
          page++;

          if (first) {
            first = false;
            if (result.items.length && result.items.some((c) => rootIds.has(c.id))) break;
          }

          for (const chat of result.items) {
            if (!chat || !chat.id) continue;
            mapping.set(chat.id, project.id);
            if (!rootIds.has(chat.id)) {
              collected.set(chat.id, { item: chat, projectId: project.id });
            }
          }

          if (result.cursor == null || result.cursor === cursor) break;
          cursor = result.cursor;
          await sleep(30);
        }
      } catch (err) {
        if (err && (err.status === 401 || err.status === 403)) throw err;
        // Skip a project that fails; the rest of the sync still works.
      } finally {
        done++;
        if (onProgress) onProgress({ done, total: projects.length, found: collected.size });
      }
    }
  }

  const workers = Array.from({ length: Math.min(4, Math.max(1, projects.length)) }, worker);
  await Promise.all(workers);
  return { hidden: collected, mapping };
}

/* ------------------------------------------------------------------ */
/* Full sync                                                           */
/* ------------------------------------------------------------------ */

function cleanTitle(title) {
  const t = typeof title === 'string' ? title.trim() : '';
  return t || 'Untitled chat';
}

async function fullSync({ deep, onProgress, isCancelled }) {
  forceBridge = false;
  tokenCache = '';
  await closeOwnedBridge();

  const progress = (msg) => {
    if (onProgress) onProgress(msg);
  };

  progress({ phase: 'auth', label: 'Connecting to ChatGPT…', indeterminate: true });
  // Warm the token, but don't hard-fail: the page-context fallback may still work.
  await getToken().catch(() => {});

  progress({ phase: 'projects', label: 'Loading projects…', indeterminate: true });

  const projectsPromise = crawlProjects({
    isCancelled,
    onProgress: (p) => progress({ phase: 'projects', label: `Loading projects… ${p.done}`, indeterminate: true }),
  }).catch((err) => {
    if (err && (err.status === 401 || err.status === 403)) throw err;
    return [];
  });

  const archivedPromise = crawlRoot({
    archived: true,
    isCancelled,
    onProgress: (p) =>
      progress({
        phase: 'archived',
        label: `Loading archived chats… ${p.done.toLocaleString()}`,
        done: p.done,
        total: p.total,
      }),
  }).catch(() => []);

  const activePromise = crawlRoot({
    archived: false,
    isCancelled,
    onProgress: (p) =>
      progress({
        phase: 'chats',
        label: `Loading chats… ${p.done.toLocaleString()}`,
        done: p.done,
        total: p.total,
      }),
  });

  const [projects, active, archived] = await Promise.all([projectsPromise, activePromise, archivedPromise]);

  const projectIds = new Set(projects.map((p) => p.id));
  const chats = new Map();

  const addChat = (item, ctx) => {
    if (!item || !item.id) return;
    const id = String(item.id);
    const existing = chats.get(id);
    const gizmoId = typeof item.gizmo_id === 'string' ? item.gizmo_id : null;

    if (existing) {
      if (!existing.projectId && ctx.projectId) {
        existing.projectId = ctx.projectId;
        existing.isGpt = false;
      }
      if (ctx.archived) existing.archived = true;
      return;
    }

    let projectId = ctx.projectId || null;
    if (!projectId && gizmoId && projectIds.has(gizmoId)) projectId = gizmoId;

    const created = toMs(item.create_time);
    const updated = toMs(item.update_time) || created;

    chats.set(id, {
      id,
      title: cleanTitle(item.title),
      created,
      updated,
      archived: !!ctx.archived || !!item.is_archived,
      projectId,
      gizmoId,
      isGpt: !projectId && !!gizmoId,
      pinned: !!item.pinned_time,
    });
  };

  for (const item of active) addChat(item, { archived: false });
  for (const item of archived) addChat(item, { archived: true });

  if (deep && projects.length) {
    progress({
      phase: 'deep',
      label: `Scanning ${projects.length} project${projects.length === 1 ? '' : 's'}…`,
      done: 0,
      total: projects.length,
    });
    const rootIds = new Set([...active, ...archived].map((c) => c && c.id).filter(Boolean));
    const { hidden, mapping } = await scanProjects(projects, rootIds, {
      isCancelled,
      onProgress: (p) =>
        progress({
          phase: 'deep',
          label: `Scanning projects… ${p.done}/${p.total}`,
          done: p.done,
          total: p.total,
        }),
    });

    for (const [id, projectId] of mapping) {
      const chat = chats.get(id);
      if (chat && !chat.projectId) {
        chat.projectId = projectId;
        chat.isGpt = false;
      }
    }
    for (const [id, entry] of hidden) {
      if (!chats.has(id)) addChat(entry.item, { archived: false, projectId: entry.projectId });
    }
  }

  const values = [...chats.values()].sort((a, b) => b.updated - a.updated);
  return {
    version: 1,
    syncedAt: Date.now(),
    deep: !!deep,
    projects,
    chats: values,
  };
}

/* ------------------------------------------------------------------ */
/* Mutations                                                           */
/* ------------------------------------------------------------------ */

async function performAction(kind, ids, { onProgress, isCancelled, projectId = null }) {
  const body =
    kind === 'delete'
      ? { is_visible: false }
      : kind === 'archive'
        ? { is_archived: true }
        : kind === 'unarchive'
          ? { is_archived: false }
          : { gizmo_id: projectId || '' };
  const payload = JSON.stringify(body);
  const succeeded = [];
  const failed = [];
  let index = 0;
  let done = 0;
  let stopped = false;

  async function worker() {
    while (!stopped) {
      if (isCancelled()) return;
      const i = index++;
      if (i >= ids.length) return;
      const id = ids[i];

      try {
        const res = await apiFetch(`${API}/conversation/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: payload,
          headers: { 'content-type': 'application/json' },
        });
        if (!res.ok) throw new ApiError(`HTTP ${res.status}`, res.status);
        succeeded.push(id);
      } catch (err) {
        failed.push({ id, error: (err && err.message) || String(err) });
        if (err && (err.status === 401 || err.status === 403)) stopped = true;
      }

      done++;
      if (onProgress) onProgress({ done, total: ids.length });
      await sleep(50);
    }
  }

  const workers = Array.from({ length: Math.min(4, Math.max(1, ids.length)) }, worker);
  await Promise.all(workers);
  return { succeeded, failed };
}

/* ------------------------------------------------------------------ */
/* Messaging                                                           */
/* ------------------------------------------------------------------ */

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== MANAGER_PORT) return;

  const send = (msg) => {
    try {
      port.postMessage(msg);
    } catch {
      // Manager tab closed.
    }
  };

  let syncJob = null;
  let actionJob = null;

  port.onDisconnect.addListener(() => {
    if (syncJob) syncJob.cancelled = true;
    if (actionJob) actionJob.cancelled = true;
    closeOwnedBridge();
  });

  port.onMessage.addListener(async (msg) => {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'cancel') {
      if (syncJob) syncJob.cancelled = true;
      if (actionJob) actionJob.cancelled = true;
      return;
    }

    if (msg.type === 'sync') {
      if (syncJob || actionJob) {
        send({ type: 'busy' });
        return;
      }
      syncJob = { cancelled: false };
      const job = syncJob;

      try {
        const data = await fullSync({
          deep: !!msg.deep,
          isCancelled: () => job.cancelled,
          onProgress: (p) => send({ type: 'progress', ...p }),
        });
        if (job.cancelled) send({ type: 'sync-cancelled' });
        else send({ type: 'sync-done', data });
      } catch (err) {
        send({
          type: 'sync-error',
          message: (err && err.message) || 'Something went wrong while syncing.',
          status: (err && err.status) || 0,
        });
      } finally {
        syncJob = null;
        await closeOwnedBridge();
      }
      return;
    }

    if (msg.type === 'action' || msg.type === 'move' || msg.type === 'create-project') {
      const isMove = msg.type === 'move';
      const isCreate = msg.type === 'create-project';
      if (!isCreate && (!Array.isArray(msg.ids) || !msg.ids.length)) return;
      if (syncJob || actionJob) {
        send({ type: 'busy' });
        return;
      }
      actionJob = { cancelled: false };
      const job = actionJob;
      const kind = isCreate
        ? 'create'
        : isMove
          ? 'move'
          : msg.kind === 'archive' || msg.kind === 'unarchive'
            ? msg.kind
            : 'delete';

      try {
        let project = null;
        if (isCreate || (isMove && msg.newProjectName)) {
          send({
            type: 'action-progress',
            kind: isCreate ? 'create' : 'move',
            done: 0,
            total: isCreate ? 1 : msg.ids.length,
            label: 'Creating project…',
          });
          project = await createProject(isCreate ? msg.name : msg.newProjectName);
        }

        if (isCreate) {
          send({ type: 'project-created', project });
        } else {
          const projectId = isMove ? (project ? project.id : msg.projectId || null) : null;
          const result = await performAction(kind, msg.ids, {
            projectId,
            isCancelled: () => job.cancelled,
            onProgress: (p) => send({ type: 'action-progress', kind, ...p }),
          });
          const attempted = result.succeeded.length + result.failed.length;
          send({
            type: 'action-done',
            kind,
            cancelled: job.cancelled && attempted < msg.ids.length,
            projectId,
            project,
            ...result,
          });
        }
      } catch (err) {
        send({
          type: isCreate ? 'project-create-error' : 'action-error',
          kind,
          message:
            (err && err.message) ||
            (isCreate ? 'Could not create the project.' : 'Something went wrong.'),
          status: (err && err.status) || 0,
        });
      } finally {
        actionJob = null;
      }
    }
  });
});

/* ------------------------------------------------------------------ */
/* Toolbar / install                                                   */
/* ------------------------------------------------------------------ */

const MANAGER_URL = chrome.runtime.getURL('manager.html');

async function openManager() {
  const tabs = await chrome.tabs.query({ url: MANAGER_URL });
  const existing = tabs.find((t) => t.id != null);
  if (existing) {
    await chrome.tabs.update(existing.id, { active: true });
    try {
      await chrome.windows.update(existing.windowId, { focused: true });
    } catch {
      // Window may not exist anymore.
    }
    return;
  }
  await chrome.tabs.create({ url: MANAGER_URL });
}

chrome.action.onClicked.addListener(() => {
  openManager().catch(() => {});
});

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    openManager().catch(() => {});
  }
});

