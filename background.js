/* ChatGPT Chat Manager — background service worker
 * Talks to ChatGPT's internal backend using your existing browser session.
 * Chat metadata is cached locally; the access token stays in memory.
 * No analytics, no remote servers, no third-party code.
 */
'use strict';

const ORIGIN = 'https://chatgpt.com';
const API = '/backend-api';
const PAGE_LIMIT = 100;
const PROJECT_PAGE_LIMIT = 50;
const MANAGER_PORT = 'chat-manager';
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_IDS = 100000;
const ACTION_KINDS = new Set(['delete', 'archive', 'unarchive', 'move']);
const MESSAGE_ACTION_KINDS = new Set(['delete', 'archive', 'unarchive']);
const API_ROUTES = [
  { re: /^\/api\/auth\/session$/, methods: ['GET'] },
  { re: /^\/backend-api\/conversations$/, methods: ['GET'] },
  { re: /^\/backend-api\/gizmos\/snorlax\/sidebar$/, methods: ['GET'] },
  { re: /^\/backend-api\/gizmos\/[A-Za-z0-9_-]{1,128}\/conversations$/, methods: ['GET'] },
  { re: /^\/backend-api\/projects$/, methods: ['POST'] },
  { re: /^\/backend-api\/conversation\/[A-Za-z0-9_-]{1,128}$/, methods: ['GET', 'PATCH'] },
];
const ALLOWED_QUERY_KEYS = new Set([
  'offset',
  'limit',
  'order',
  'is_archived',
  'conversations_per_gizmo',
  'cursor',
]);

class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function assertAllowedRequest(relPath, method) {
  if (typeof relPath !== 'string' || !relPath.startsWith('/')) {
    throw new ApiError('Blocked an invalid request.');
  }

  const queryIndex = relPath.indexOf('?');
  const pathname = queryIndex === -1 ? relPath : relPath.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : relPath.slice(queryIndex + 1);
  const verb = String(method || 'GET').toUpperCase();
  const route = API_ROUTES.find((entry) => entry.re.test(pathname));

  if (!route) throw new ApiError('Blocked a request to an unexpected path.');
  if (!route.methods.includes(verb)) throw new ApiError('Blocked an unexpected request method.');

  if (query) {
    for (const key of new URLSearchParams(query).keys()) {
      if (!ALLOWED_QUERY_KEYS.has(key)) throw new ApiError('Blocked an unexpected request parameter.');
    }
  }
}

function validIds(value) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_IDS &&
    value.every((id) => typeof id === 'string' && SAFE_ID.test(id))
  );
}

function validOptionalId(value) {
  return value == null || value === '' || (typeof value === 'string' && SAFE_ID.test(value));
}

function validAccountKey(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 256;
}

let tokenCache = '';
let accountIdCache = '';
let sessionLoaded = false;
let bridgeTabId = null;
let bridgeOwned = false;
let forceBridge = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ */
/* Session / token                                                     */
/* ------------------------------------------------------------------ */

async function sessionAccountId(data) {
  const user = data && data.user;
  const candidates = [user && user.id, data && data.account_id, data && data.accountId];
  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const value = candidate.trim();
      if (value && value.length <= 256) return value;
    }
  }

  // Fall back to a one-way hash of the account email so caching still works on
  // accounts whose session does not expose an opaque user id.
  const email = user && typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (email && typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
      const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
      return `email:${hex}`;
    } catch {
      // Fall through.
    }
  }

  return '';
}

async function readSessionDirect() {
  const res = await fetch(`${ORIGIN}/api/auth/session`, {
    credentials: 'include',
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) throw new ApiError(`Could not read your ChatGPT session (HTTP ${res.status}).`, res.status);
  try {
    return await res.json();
  } catch {
    throw new ApiError('ChatGPT returned an unexpected session response. Are you signed in?', res.status);
  }
}

async function getSession(force = false, { createBridgeTab = true } = {}) {
  if (sessionLoaded && !force) {
    return { token: tokenCache, accountId: accountIdCache };
  }

  let data = null;
  let lastError = null;

  try {
    data = await readSessionDirect();
  } catch (err) {
    lastError = err;
  }

  if (!data) {
    try {
      const res = await bridgeFetch('/api/auth/session', {}, { createBridgeTab });
      if (!res.ok) throw new ApiError(`Could not read your ChatGPT session (HTTP ${res.status}).`, res.status);
      data = await res.json();
    } catch (err) {
      lastError = err;
    }
  }

  if (!data) {
    if (lastError instanceof ApiError) throw lastError;
    throw new ApiError('No ChatGPT session found. Open chatgpt.com, sign in, then refresh.', 401);
  }

  const token = typeof data.accessToken === 'string' ? data.accessToken : '';
  if (!token) {
    throw new ApiError('No ChatGPT session found. Open chatgpt.com, sign in, then refresh.', 401);
  }

  tokenCache = token;
  accountIdCache = await sessionAccountId(data);
  sessionLoaded = true;
  return { token: tokenCache, accountId: accountIdCache };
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

function ensureBridgeTab({ create = true } = {}) {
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

    if (!create) return null;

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

async function bridgeFetch(relPath, { method = 'GET', body = null, headers = {} } = {}, { createBridgeTab = true } = {}) {
  assertAllowedRequest(relPath, method);
  const h = { accept: 'application/json', ...headers };
  if (body != null) h['content-type'] = 'application/json';
  const opts = { method, body, headers: h };

  let result;
  try {
    const tabId = await ensureBridgeTab({ create: createBridgeTab });
    if (tabId == null) throw new ApiError('No open chatgpt.com tab is available for the fallback request.');
    result = await executeInTab(tabId, relPath, opts);
  } catch (err) {
    // The tab may have been closed or reloaded — retry once with a fresh one.
    bridgeTabId = null;
    bridgeOwned = false;
    try {
      const tabId = await ensureBridgeTab({ create: createBridgeTab });
      if (tabId == null) throw new ApiError('No open chatgpt.com tab is available for the fallback request.');
      result = await executeInTab(tabId, relPath, opts);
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
  assertAllowedRequest(relPath, method);
  if (!forceBridge) {
    try {
      const { token } = await getSession();
      const res = await rawFetch(relPath, { method, body, headers, token });

      if (res.status === 401) {
        const fresh = await getSession(true).then((session) => session.token).catch(() => '');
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
// list, its chats are covered there and carry a gizmo_id — so we stop after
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
  accountIdCache = '';
  sessionLoaded = false;
  await closeOwnedBridge();

  const progress = (msg) => {
    if (onProgress) onProgress(msg);
  };

  progress({ phase: 'auth', label: 'Connecting to ChatGPT…', indeterminate: true });
  // Warm the session, but don't hard-fail: the page-context fallback may still work.
  const startSession = await getSession().catch(() => null);
  const startAccountId = startSession ? startSession.accountId : '';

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
  const session = await getSession().catch(() => null);
  const accountId = session ? session.accountId : '';

  // If the signed-in account changed while pages were being fetched, the list
  // may mix two accounts. Refuse to hand it to the manager.
  if (startAccountId && accountId && startAccountId !== accountId) {
    throw new ApiError('The signed-in account changed during sync. Sign in and retry.', 401);
  }

  return {
    version: 1,
    accountId,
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
  if (!ACTION_KINDS.has(kind)) throw new ApiError('Unsupported action.');
  if (!validIds(ids)) throw new ApiError('Invalid chat selection.');
  if (kind === 'move' && !validOptionalId(projectId)) throw new ApiError('Invalid destination project.');

  let body;
  if (kind === 'delete') body = { is_visible: false };
  else if (kind === 'archive') body = { is_archived: true };
  else if (kind === 'unarchive') body = { is_archived: false };
  else body = { gizmo_id: projectId || '' };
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
/* Conversation export                                                 */
/* ------------------------------------------------------------------ */

function conversationPartText(part) {
  if (typeof part === 'string') return part;
  if (!part || typeof part !== 'object') return '';
  if (typeof part.text === 'string') return part.text;
  if (typeof part.name === 'string' && part.name.trim()) return `[Attachment: ${part.name.trim()}]`;
  if (part.content_type === 'image_asset_pointer' || part.asset_pointer) return '[Image attachment]';
  if (part.content_type === 'audio_asset_pointer' || part.audio_asset_pointer) return '[Audio attachment]';
  return '';
}

function conversationText(content) {
  if (!content || typeof content !== 'object') return '';
  if (Array.isArray(content.parts)) {
    return content.parts
      .map(conversationPartText)
      .filter((part) => part && part.trim())
      .join('\n')
      .trim();
  }
  if (typeof content.text === 'string') return content.text.trim();
  return '';
}

function normalizeConversation(id, data) {
  const source = data && typeof data === 'object' ? data : {};
  const mapping = source.mapping && typeof source.mapping === 'object' ? source.mapping : null;
  if (!mapping) throw new ApiError('ChatGPT returned an unexpected conversation response.');

  let nodeId = '';
  if (typeof source.current_node === 'string' && mapping[source.current_node]) {
    nodeId = source.current_node;
  } else {
    let newest = null;
    for (const [key, node] of Object.entries(mapping)) {
      if (!node || !node.message) continue;
      const children = Array.isArray(node.children) ? node.children : [];
      if (children.length) continue;
      const stamp = toMs(node.message.create_time);
      if (!newest || stamp > newest.stamp) newest = { key, stamp };
    }
    nodeId = newest ? newest.key : '';
  }

  const chain = [];
  const seen = new Set();
  while (typeof nodeId === 'string' && nodeId && mapping[nodeId] && !seen.has(nodeId) && chain.length < 10000) {
    seen.add(nodeId);
    const node = mapping[nodeId];
    chain.push(node);
    nodeId = typeof node.parent === 'string' ? node.parent : '';
  }
  chain.reverse();

  const messages = [];
  for (const node of chain) {
    const message = node && node.message;
    if (!message || typeof message !== 'object') continue;
    const role = message.author && message.author.role;
    if (role !== 'user' && role !== 'assistant') continue;
    const metadata = message.metadata || {};
    if (metadata.is_visually_hidden_from_conversation === true) continue;

    const content = message.content && typeof message.content === 'object' ? message.content : {};
    const contentType = typeof content.content_type === 'string' ? content.content_type : 'text';
    if (contentType !== 'text' && contentType !== 'multimodal_text' && contentType !== 'code') continue;

    let text = '';
    if (contentType === 'code' && typeof content.text === 'string') text = content.text.trim();
    else text = conversationText(content);
    if (!text) continue;

    let language = '';
    if (contentType === 'code') {
      const recipient = typeof message.recipient === 'string' ? message.recipient.toLowerCase() : '';
      if (/^[a-z0-9+#-]{1,24}$/.test(recipient)) language = recipient === 'shell' ? 'bash' : recipient;
    }

    messages.push({
      role,
      contentType,
      language,
      text,
      createdAt: toMs(message.create_time),
    });
  }

  if (!messages.length) throw new ApiError('This chat has no exportable messages.');

  return {
    id,
    title: cleanTitle(source.title),
    updatedAt: toMs(source.update_time),
    messages,
  };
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
  let exportJob = null;

  port.onDisconnect.addListener(() => {
    if (syncJob) syncJob.cancelled = true;
    if (actionJob) actionJob.cancelled = true;
    if (exportJob) exportJob.cancelled = true;
    closeOwnedBridge();
  });

  port.onMessage.addListener(async (msg) => {
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'cancel') {
      if (syncJob) syncJob.cancelled = true;
      if (actionJob) actionJob.cancelled = true;
      if (exportJob) exportJob.cancelled = true;
      return;
    }

    if (msg.type === 'sync') {
      if (syncJob || actionJob || exportJob) {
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

    if (msg.type === 'identity') {
      try {
        const session = await getSession(true, { createBridgeTab: !msg.watch });
        send({ type: 'identity', accountId: session.accountId || '' });
      } catch {
        send({ type: 'identity', accountId: '' });
      } finally {
        await closeOwnedBridge();
      }
      return;
    }

    if (msg.type === 'export-chat') {
      const id = typeof msg.id === 'string' && SAFE_ID.test(msg.id) ? msg.id : '';
      if (!id) {
        send({ type: 'export-chat-error', id: '', message: 'Invalid chat selection.' });
        return;
      }
      if (syncJob || actionJob || exportJob) {
        send({
          type: 'export-chat-error',
          id,
          message: 'Another task is still running. Try again when it finishes.',
        });
        return;
      }

      exportJob = { cancelled: false };
      const job = exportJob;

      try {
        if (!validAccountKey(msg.accountId)) {
          throw new ApiError('Your ChatGPT account could not be verified. Refresh, then try again.', 401);
        }
        const session = await getSession(true).catch(() => null);
        if (!session || !session.accountId || session.accountId !== msg.accountId) {
          throw new ApiError('The signed-in ChatGPT account changed. Refresh, then try again.', 401);
        }
        if (job.cancelled) return;

        const res = await apiFetch(`${API}/conversation/${encodeURIComponent(id)}`, { method: 'GET' });
        if (!res.ok) throw httpError(res, 'this chat');
        const data = await jsonOf(res);
        const conversation = normalizeConversation(id, data);
        if (!job.cancelled) send({ type: 'export-chat-done', id, conversation });
      } catch (err) {
        if (!job.cancelled) {
          send({
            type: 'export-chat-error',
            id,
            message: (err && err.message) || 'Could not export this chat.',
            status: (err && err.status) || 0,
          });
        }
      } finally {
        exportJob = null;
        await closeOwnedBridge();
      }
      return;
    }

    if (msg.type === 'action' || msg.type === 'move' || msg.type === 'create-project') {
      const isMove = msg.type === 'move';
      const isCreate = msg.type === 'create-project';

      if (isCreate) {
        if (typeof msg.name !== 'string' || !msg.name.trim() || msg.name.trim().length > 120) {
          send({ type: 'project-create-error', message: 'Enter a project name (120 characters max).' });
          return;
        }
      } else {
        if (!validIds(msg.ids)) {
          send({
            type: 'action-error',
            kind: isMove ? 'move' : msg.kind,
            message: 'Invalid chat selection.',
          });
          return;
        }
        if (isMove) {
          if (!validOptionalId(msg.projectId)) {
            send({ type: 'action-error', kind: 'move', message: 'Invalid destination project.' });
            return;
          }
          if (msg.newProjectName != null && typeof msg.newProjectName !== 'string') {
            send({ type: 'action-error', kind: 'move', message: 'Invalid project name.' });
            return;
          }
          if (typeof msg.newProjectName === 'string' && msg.newProjectName.trim().length > 120) {
            send({
              type: 'action-error',
              kind: 'move',
              message: 'Project name is too long (120 characters max).',
            });
            return;
          }
        } else if (!MESSAGE_ACTION_KINDS.has(msg.kind)) {
          send({ type: 'action-error', message: 'Invalid action request.' });
          return;
        }
      }

      if (syncJob || actionJob || exportJob) {
        send({ type: 'busy' });
        return;
      }

      actionJob = { cancelled: false };
      const job = actionJob;
      const kind = isCreate ? 'create' : isMove ? 'move' : msg.kind;

      // Mutations are bound to the account whose chats the manager displayed.
      // If the session now belongs to someone else (or cannot be verified),
      // refuse before touching anything.
      if (!validAccountKey(msg.accountId)) {
        actionJob = null;
        send({
          type: isCreate ? 'project-create-error' : 'action-error',
          kind,
          message: 'Your ChatGPT account could not be verified. Refresh, then try again.',
          status: 401,
        });
        return;
      }

      const session = await getSession(true).catch(() => null);
      if (job.cancelled) {
        actionJob = null;
        await closeOwnedBridge();
        return;
      }
      if (!session || !session.accountId || session.accountId !== msg.accountId) {
        actionJob = null;
        await closeOwnedBridge();
        send({
          type: isCreate ? 'project-create-error' : 'action-error',
          kind,
          message: 'The signed-in ChatGPT account changed. Refresh, then try again.',
          status: 401,
        });
        return;
      }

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
        await closeOwnedBridge();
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

