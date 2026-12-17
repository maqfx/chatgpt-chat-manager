/* ChatGPT Chat Manager — manager page */
'use strict';

const PAGE = 150;
const CACHE_KEY = 'cache:v2';
const LEGACY_CACHE_KEY = 'cache:v1';
const SETTINGS_KEY = 'settings:v1';
const COLLAPSED_KEY = 'chat-manager-collapsed';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const els = {
  main: $('#main'),
  list: $('#list'),
  empty: $('#empty'),
  sidebar: $('#sidebar'),
  sentinel: $('#sentinel'),
  search: $('#searchInput'),
  statusLine: $('#statusLine'),
  refreshBtn: $('#refreshBtn'),
  settingsBtn: $('#settingsBtn'),
  settingsPop: $('#settingsPop'),
  deepScanToggle: $('#deepScanToggle'),
  resyncBtn: $('#resyncBtn'),
  clearCacheBtn: $('#clearCacheBtn'),
  progress: $('#progress'),
  progressBar: $('#progressBar'),
  taskPanel: $('#taskPanel'),
  taskLabel: $('#taskLabel'),
  taskPercent: $('#taskPercent'),
  taskBar: $('#taskBar'),
  taskCancel: $('#taskCancel'),
  banner: $('#banner'),
  resultCount: $('#resultCount'),
  sortSelect: $('#sortSelect'),
  yearSelect: $('#yearSelect'),
  collapseToggle: $('#collapseToggle'),
  selectAll: $('#selectAll'),
  selectionBar: $('#selectionBar'),
  selectionCount: $('#selectionCount'),
  moveBtn: $('#moveBtn'),
  archiveBtn: $('#archiveBtn'),
  unarchiveBtn: $('#unarchiveBtn'),
  modalBackdrop: $('#modalBackdrop'),
  modalIcon: $('#modalIcon'),
  modalTitle: $('#modalTitle'),
  modalText: $('#modalText'),
  modalDetails: $('#modalDetails'),
  modalCancel: $('#modalCancel'),
  modalConfirm: $('#modalConfirm'),
  moveBackdrop: $('#moveBackdrop'),
  moveIcon: $('#moveIcon'),
  moveTitle: $('#moveTitle'),
  moveText: $('#moveText'),
  moveList: $('#moveList'),
  moveNewWrap: $('#moveNewWrap'),
  moveNewName: $('#moveNewName'),
  moveNote: $('#moveNote'),
  moveCancel: $('#moveCancel'),
  moveConfirm: $('#moveConfirm'),
  exportBackdrop: $('#exportBackdrop'),
  exportIcon: $('#exportIcon'),
  exportTitle: $('#exportTitle'),
  exportText: $('#exportText'),
  exportChatTitle: $('#exportChatTitle'),
  exportMarkdown: $('#exportMarkdown'),
  exportPdf: $('#exportPdf'),
  exportCancel: $('#exportCancel'),
  toasts: $('#toasts'),
};

const state = {
  chats: [],
  projects: [],
  accountId: '',
  syncedAt: 0,
  deep: false,
  filter: { type: 'all' },
  query: '',
  sort: 'updated',
  year: '',
  selected: new Set(),
  pendingIds: new Set(),
  collapsed: new Set(),
  view: [],
  renderPlan: [],
  renderIndex: 0,
  lastName: null,
  lastIndex: -1,
  dragIds: [],
  move: null,
  port: null,
  connected: false,
  identityWaiter: null,
  identityPending: false,
  syncing: false,
  busy: false,
  exporting: false,
  pendingExport: null,
  exportId: '',
  busyRetry: false,
  cancelling: false,
  progress: null,
  actionProgress: null,
  error: '',
  settings: { deepScan: true },
  unloaded: false,
};

const ICONS = {
  chat: '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.6-.7L3 21l1.8-5.1A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z"/></svg>',
  inbox: '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4Z"/></svg>',
  archive: '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>',
  folder: '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>',
  spark: '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8Z"/></svg>',
  open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M20 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="m19 6-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
  empty: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.6-.7L3 21l1.8-5.1A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v5c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6Z"/><path d="m9 12 2 2 4-4"/></svg>',
  plus: '<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 13h6"/><path d="m13 11 2 2-2 2"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="m8 11 4 4 4-4"/><path d="M5 20h14"/></svg>',
  chevron: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
};

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hueFor(id) {
  const source = String(id);
  let h = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) {
    h ^= source.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  // Keep away from muddy yellows/browns and near-identical neighbours.
  return ((h >>> 0) % 320 + 160) % 360;
}

function timeAgo(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const sec = Math.max(0, Math.round(diff / 1000));
  if (sec < 45) return 'just now';
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  if (day === 1) return 'yesterday';
  if (day < 7) return `${day}d ago`;
  if (day < 30) return `${Math.round(day / 7)}w ago`;
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

function fullDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

function projectOf(chat) {
  if (!chat.projectId) return null;
  return state.projects.find((p) => p.id === chat.projectId) || null;
}

function acceptProject(project) {
  if (!project || project.id == null) return null;
  const id = String(project.id);
  const name = String(project.name || 'Untitled project');
  const existing = state.projects.find((p) => p.id === id);
  if (existing) existing.name = name;
  else state.projects.push({ id, name, emoji: project.emoji || null });
  return id;
}

function projectName(chat) {
  if (chat.projectId) {
    const p = projectOf(chat);
    return p ? p.name : 'Project';
  }
  return chat.isGpt ? 'Custom GPT' : '';
}

function chatDate(chat) {
  return state.sort === 'created' ? chat.created : chat.updated;
}

function chatYear(chat) {
  const ts = chatDate(chat);
  return ts ? new Date(ts).getFullYear() : null;
}

// Builds the render sequence once per view change. Groups are collapsible
// without touching the underlying filtered list used by selection/search.
function buildRenderPlan(list) {
  if (state.sort === 'title') {
    return list.map((chat) => ({ type: 'row', chat }));
  }

  const items = list.map((chat) => {
    const ts = chatDate(chat);
    if (!ts) return { chat, year: 'undated', month: 'undated', date: null };
    const date = new Date(ts);
    const year = String(date.getFullYear());
    const month = `${year}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    return { chat, year, month, date };
  });

  const yearCounts = new Map();
  const monthCounts = new Map();
  for (const item of items) {
    yearCounts.set(item.year, (yearCounts.get(item.year) || 0) + 1);
    monthCounts.set(item.month, (monthCounts.get(item.month) || 0) + 1);
  }

  const plan = [];
  let year = null;
  let month = null;

  for (const item of items) {
    if (item.year !== year) {
      year = item.year;
      month = null;
      const key = `y:${year}`;
      plan.push({
        type: 'year',
        key,
        label: year === 'undated' ? 'Undated' : year,
        count: yearCounts.get(year) || 0,
        collapsed: state.collapsed.has(key),
      });
    }
    if (state.collapsed.has(`y:${year}`)) continue;

    if (item.month !== month) {
      month = item.month;
      const key = `m:${month}`;
      plan.push({
        type: 'month',
        key,
        label: month === 'undated' ? 'No date' : item.date.toLocaleDateString(undefined, { month: 'long' }),
        count: monthCounts.get(month) || 0,
        collapsed: state.collapsed.has(key),
      });
    }
    if (state.collapsed.has(`m:${month}`)) continue;

    plan.push({ type: 'row', chat: item.chat });
  }
  return plan;
}

function renderYearOptions() {
  const counts = new Map();
  for (const chat of state.chats) {
    if (!matchesFilter(chat)) continue;
    const year = chatYear(chat);
    if (year) counts.set(year, (counts.get(year) || 0) + 1);
  }
  const years = [...counts.keys()].sort((a, b) => b - a);

  if (state.year && !counts.has(Number(state.year))) state.year = '';

  els.yearSelect.innerHTML = ['<option value="">All years</option>']
    .concat(
      years.map(
        (year) => `<option value="${year}">${year} (${(counts.get(year) || 0).toLocaleString()})</option>`,
      ),
    )
    .join('');
  els.yearSelect.value = state.year;
  els.yearSelect.disabled = years.length < 2;
}

function loadCollapsed() {
  try {
    const raw = localStorage.getItem(COLLAPSED_KEY);
    const value = raw ? JSON.parse(raw) : [];
    if (Array.isArray(value)) {
      state.collapsed = new Set(value.filter((key) => typeof key === 'string'));
    }
  } catch {
    // Ignore malformed preferences.
  }
}

function saveCollapsed() {
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...state.collapsed]));
  } catch {
    // Ignore.
  }
}

function renderAll() {
  renderYearOptions();
  renderSidebar();
  rebuildView();
}

/* ------------------------------------------------------------------ */
/* Settings + cache                                                    */
/* ------------------------------------------------------------------ */

async function loadSettings() {
  try {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    const value = stored[SETTINGS_KEY];
    if (value && typeof value === 'object') {
      state.settings.deepScan = value.deepScan !== false;
    }
  } catch {
    // Ignore storage errors.
  }
  els.deepScanToggle.checked = state.settings.deepScan;
}

async function saveSettings() {
  try {
    await chrome.storage.local.set({ [SETTINGS_KEY]: { deepScan: state.settings.deepScan } });
  } catch {
    // Ignore.
  }
}

async function readCache() {
  let stored;
  try {
    stored = await chrome.storage.local.get([CACHE_KEY, LEGACY_CACHE_KEY]);
  } catch {
    return null;
  }

  const staleKeys = [];
  if (stored[LEGACY_CACHE_KEY] !== undefined) staleKeys.push(LEGACY_CACHE_KEY);

  const cache = stored[CACHE_KEY];
  const valid =
    cache &&
    Array.isArray(cache.chats) &&
    typeof cache.accountId === 'string' &&
    cache.accountId.length > 0 &&
    cache.accountId.length <= 256;

  // Caches written before account binding existed cannot be attributed to a
  // signed-in account, so they are discarded rather than shown.
  if (!valid && cache !== undefined) staleKeys.push(CACHE_KEY);
  if (staleKeys.length) {
    try {
      await chrome.storage.local.remove(staleKeys);
    } catch {
      // Ignore.
    }
  }

  return valid ? cache : null;
}

function applyCache(cache) {
  state.chats = cache.chats;
  state.projects = Array.isArray(cache.projects) ? cache.projects : [];
  state.accountId = cache.accountId;
  state.syncedAt = cache.syncedAt || 0;
  state.deep = !!cache.deep;

  const ids = new Set(state.chats.map((chat) => chat.id));
  for (const id of [...state.selected]) if (!ids.has(id)) state.selected.delete(id);

  renderAll();
  renderStatus();
}

async function purgeCache() {
  try {
    await chrome.storage.local.remove([CACHE_KEY, LEGACY_CACHE_KEY]);
  } catch {
    // Ignore.
  }
  state.accountId = '';
}

function saveCache() {
  if (!state.accountId) return;
  try {
    chrome.storage.local
      .set({
        [CACHE_KEY]: {
          version: 2,
          accountId: state.accountId,
          syncedAt: state.syncedAt,
          deep: state.deep,
          projects: state.projects,
          chats: state.chats,
        },
      })
      .catch(() => {});
  } catch {
    // Ignore quota errors.
  }
}

function clearLocalChats() {
  purgeCache();
  state.accountId = '';
  state.chats = [];
  state.projects = [];
  state.syncedAt = 0;
  state.deep = false;
  state.selected.clear();
  state.pendingIds.clear();
  state.dragIds = [];
  renderAll();
  renderStatus();
  renderEmpty();
}

/* ------------------------------------------------------------------ */
/* Background connection                                               */
/* ------------------------------------------------------------------ */

function connect() {
  if (state.unloaded) return;
  let port;
  try {
    port = chrome.runtime.connect({ name: 'chat-manager' });
  } catch {
    return;
  }
  state.port = port;
  state.connected = true;
  port.onMessage.addListener(onMessage);
  port.onDisconnect.addListener(() => {
    state.port = null;
    state.connected = false;
    if (state.unloaded) return;
    if (state.syncing || state.busy || state.exporting) {
      state.syncing = false;
      state.busy = false;
      state.exporting = false;
      state.pendingExport = null;
      setError('The background worker stopped unexpectedly. Retrying…');
      renderStatus();
    }
    setTimeout(connect, 700);
  });
}

function ensurePort() {
  if (!state.port) connect();
  return state.port;
}

function send(message) {
  const port = ensurePort();
  if (!port) return false;
  try {
    port.postMessage(message);
    return true;
  } catch {
    return false;
  }
}

function requestIdentity(watch = false) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (accountId) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (state.identityWaiter === finish) state.identityWaiter = null;
      resolve(typeof accountId === 'string' ? accountId : '');
    };
    const timer = setTimeout(() => finish(''), 6000);
    state.identityWaiter = finish;
    const message = watch ? { type: 'identity', watch: true } : { type: 'identity' };
    if (!send(message)) finish('');
  });
}

async function resolveIdentity(watch = false) {
  if (state.identityPending) return '';
  state.identityPending = true;
  try {
    return await requestIdentity(watch);
  } finally {
    state.identityPending = false;
  }
}

function busyError() {
  toast('Another task is still running. Give it a second.', 'warn');
}

function onMessage(msg) {
  if (!msg || typeof msg !== 'object') return;

  switch (msg.type) {
    case 'identity':
      if (state.identityWaiter) state.identityWaiter(msg.accountId);
      break;
    case 'progress': {
      state.syncing = true;
      state.progress = {
        label: msg.label || 'Syncing…',
        done: Number(msg.done) || 0,
        total: Number(msg.total) || 0,
        indeterminate: !!msg.indeterminate,
      };
      renderStatus();
      renderProgress();
      break;
    }
    case 'sync-done':
      state.syncing = false;
      state.busyRetry = false;
      state.cancelling = false;
      state.progress = null;
      applySync(msg.data);
      break;
    case 'sync-cancelled':
      state.syncing = false;
      state.busyRetry = false;
      state.cancelling = false;
      state.progress = null;
      renderStatus();
      renderProgress();
      toast('Sync cancelled', 'warn');
      break;
    case 'sync-error': {
      state.syncing = false;
      state.busyRetry = false;
      state.cancelling = false;
      state.progress = null;

      // A rejected session means the account is signed out or unverifiable.
      // Drop any saved history rather than keep showing it.
      const authFailure = msg.status === 401 || msg.status === 403;
      if (authFailure && (state.chats.length || state.accountId)) {
        clearLocalChats();
      }

      setError(msg.message || 'Sync failed.');
      toast(msg.message || 'Sync failed.', 'error', 7000);
      renderStatus();
      renderProgress();
      break;
    }
    case 'export-chat-done': {
      const pending = state.pendingExport;
      state.exporting = false;
      state.pendingExport = null;
      renderStatus();
      if (!pending || pending.id !== msg.id) break;
      finishExport(pending, msg.conversation);
      break;
    }
    case 'export-chat-error': {
      const pending = state.pendingExport;
      state.exporting = false;
      state.pendingExport = null;
      renderStatus();
      if (pending && msg.id && pending.id !== msg.id) break;
      const message = msg.message || 'Could not export this chat.';
      const authFailure = msg.status === 401 || msg.status === 403;
      if (authFailure && (state.chats.length || state.accountId)) {
        clearLocalChats();
        setError(message);
      }
      toast(message, 'error', 7000);
      break;
    }
    case 'action-progress':
      state.actionProgress = {
        kind: msg.kind,
        label: msg.label || '',
        done: msg.done,
        total: msg.total,
      };
      renderStatus();
      renderProgress();
      break;
    case 'action-done':
      finishAction(msg);
      break;
    case 'action-error':
      state.busy = false;
      state.cancelling = false;
      state.actionProgress = null;
      clearPending();
      renderStatus();
      renderProgress();
      toast(msg.message || 'Action failed.', 'error', 7000);
      break;
    case 'project-created':
      state.busy = false;
      state.cancelling = false;
      state.actionProgress = null;
      acceptProject(msg.project);
      saveCache();
      renderSidebar();
      renderStatus();
      renderProgress();
      toast(`Project “${(msg.project && msg.project.name) || 'Untitled'}” created`, 'success');
      break;
    case 'project-create-error':
      state.busy = false;
      state.cancelling = false;
      state.actionProgress = null;
      renderStatus();
      renderProgress();
      toast(msg.message || 'Could not create the project.', 'error', 7000);
      break;
    case 'busy':
      state.cancelling = false;
      clearPending();
      busyError();
      if (state.syncing) {
        state.syncing = false;
        state.progress = null;
        renderStatus();
        renderProgress();
        if (!state.busyRetry) {
          state.busyRetry = true;
          setTimeout(() => {
            state.busyRetry = false;
            if (!state.syncing && !state.busy) refresh();
          }, 1300);
        }
      }
      break;
    default:
      break;
  }
}

function labelForAction(kind) {
  if (kind === 'archive') return 'Archiving';
  if (kind === 'unarchive') return 'Unarchiving';
  if (kind === 'move') return 'Moving';
  if (kind === 'create') return 'Creating project';
  return 'Deleting';
}

/* ------------------------------------------------------------------ */
/* Sync                                                                */
/* ------------------------------------------------------------------ */

async function refresh(verifiedAccountId) {
  if (state.syncing || state.busy || state.identityPending || state.exporting || state.pendingExport) return;

  // Never show one account's chats while another account (or a signed-out
  // session) is active. When identity cannot be confirmed, the saved data is
  // dropped rather than displayed.
  let accountId = typeof verifiedAccountId === 'string' ? verifiedAccountId : '';
  if (!accountId) {
    accountId = await resolveIdentity();
  }
  if (state.syncing || state.busy || state.exporting || state.pendingExport) return;

  const changed = !!state.accountId && !!accountId && state.accountId !== accountId;
  if (state.chats.length && (changed || !accountId)) {
    await purgeCache();
    state.chats = [];
    state.projects = [];
    state.syncedAt = 0;
    state.deep = false;
    state.selected.clear();
    state.pendingIds.clear();
    state.dragIds = [];
    renderAll();
    renderStatus();
    renderEmpty();
  }

  state.syncing = true;
  state.cancelling = false;
  state.error = '';
  state.progress = { label: 'Connecting to ChatGPT…', done: 0, total: 0, indeterminate: true };
  hideBanner();
  renderStatus();
  renderProgress();
  renderEmpty();
  if (!send({ type: 'sync', deep: state.settings.deepScan })) {
    state.syncing = false;
    setError('Could not reach the extension background worker. Try reloading the extension.');
    renderStatus();
    renderProgress();
  }
}

async function checkActiveAccount() {
  if (state.unloaded || document.hidden || !state.chats.length) return;
  if (state.syncing || state.busy || state.identityPending || state.exporting || state.pendingExport) return;

  const previous = state.accountId;
  const accountId = await resolveIdentity(true);
  if (state.unloaded || !state.chats.length) return;
  if (accountId && accountId === state.accountId) return;

  // The browser session now belongs to another account, or it can no longer
  // be verified. Drop the old account's data without waiting for a refresh.
  if (!els.exportBackdrop.hidden) closeExportDialog();
  if (!els.moveBackdrop.hidden) hideMoveDialog();
  if (!els.modalBackdrop.hidden) closeModal(false);
  clearLocalChats();

  if (accountId) {
    if (previous && previous !== accountId) {
      toast('ChatGPT account changed. Loading chats for the current account…', 'info', 3600);
    }
    refresh(accountId);
  } else {
    setError('ChatGPT session ended or changed. Sign in at chatgpt.com, then refresh.');
  }
}

function applySync(data) {
  if (!data || !Array.isArray(data.chats)) {
    setError('ChatGPT returned no chats. Open chatgpt.com, sign in, then retry.');
    return;
  }

  const accountId =
    typeof data.accountId === 'string' && data.accountId.length > 0 && data.accountId.length <= 256
      ? data.accountId
      : '';

  if (state.accountId && accountId && state.accountId !== accountId) {
    state.selected.clear();
    state.pendingIds.clear();
    state.dragIds = [];
  }

  state.accountId = accountId;
  state.chats = data.chats;
  state.projects = Array.isArray(data.projects) ? data.projects : [];
  state.syncedAt = data.syncedAt || Date.now();
  state.deep = !!data.deep;
  state.error = '';

  const ids = new Set(state.chats.map((c) => c.id));
  for (const id of [...state.selected]) if (!ids.has(id)) state.selected.delete(id);

  hideBanner();
  saveCache();
  renderAll();
  renderStatus();
  renderProgress();
}

function setError(message) {
  state.error = message;
  showBanner(message);
  renderEmpty();
}

/* ------------------------------------------------------------------ */
/* Status + progress                                                   */
/* ------------------------------------------------------------------ */

function renderStatus() {
  if (state.syncing) {
    els.statusLine.textContent = state.progress ? state.progress.label : 'Syncing…';
  } else if (state.busy) {
    els.statusLine.textContent = state.actionProgress ? actionLabel(state.actionProgress) : 'Working…';
  } else if (state.exporting) {
    els.statusLine.textContent = 'Preparing export…';
  } else if (state.syncedAt) {
    const parts = [`${state.chats.length.toLocaleString()} chats`, `synced ${timeAgo(state.syncedAt)}`];
    if (state.deep) parts.push('deep scan');
    els.statusLine.textContent = parts.join(' • ');
  } else if (state.error) {
    els.statusLine.textContent = 'Sync failed';
  } else {
    els.statusLine.textContent = 'Not synced yet';
  }
  els.refreshBtn.classList.toggle('spinning', state.syncing);
  els.refreshBtn.disabled = state.syncing || state.busy || state.exporting;
  updateDocumentTitle();
}

function updateDocumentTitle() {
  if (state.busy && state.actionProgress) {
    document.title = `${actionLabel(state.actionProgress)} — Chat Manager`;
  } else if (state.syncing && state.progress) {
    document.title = `${state.progress.label} — Chat Manager`;
  } else {
    document.title = 'ChatGPT Chat Manager';
  }
}

function actionLabel(p) {
  if (!p) return '';
  if (p.label) return p.label;

  const kind = p.kind || '';
  if (kind === 'create') return 'Creating project…';

  const total = Math.max(0, Number(p.total) || 0);
  const done = Math.min(Math.max(0, Number(p.done) || 0), total);
  if (!total || p.indeterminate) return `${labelForAction(kind)}…`;

  const verb =
    kind === 'delete'
      ? 'Deleting'
      : kind === 'move'
        ? 'Moving'
        : kind === 'archive'
          ? 'Archiving'
          : kind === 'unarchive'
            ? 'Unarchiving'
            : 'Working on';
  return `${verb} ${done.toLocaleString()} of ${total.toLocaleString()} chat${total === 1 ? '' : 's'}…`;
}

function renderProgress() {
  const active = state.syncing || state.busy;
  const p = state.busy ? state.actionProgress : state.progress;
  if (!active || !p) {
    els.progress.hidden = true;
    els.progress.classList.remove('indeterminate');
    els.progressBar.style.width = '0%';
    els.taskPanel.hidden = true;
    els.taskPanel.classList.remove('indeterminate');
    updateStickyOffset();
    return;
  }
  els.progress.hidden = false;
  if (p.indeterminate || !p.total) {
    els.progress.classList.add('indeterminate');
    els.progressBar.style.width = '35%';
  } else {
    els.progress.classList.remove('indeterminate');
    els.progressBar.style.width = `${Math.min(100, (p.done / p.total) * 100)}%`;
  }
  renderTaskPanel(p);
}

function renderTaskPanel(p) {
  const active = state.syncing || state.busy;
  if (!active || !p) {
    els.taskPanel.hidden = true;
    return;
  }

  els.taskPanel.hidden = false;
  const kind = state.busy ? p.kind || '' : 'sync';
  els.taskPanel.classList.toggle('danger', kind === 'delete');
  els.taskPanel.classList.toggle('warning', kind === 'archive' || kind === 'unarchive');
  const indeterminate = !!p.indeterminate || !p.total;
  els.taskPanel.classList.toggle('indeterminate', indeterminate);

  let label = state.busy ? actionLabel(p) : p.label || 'Syncing…';
  let percent = '';

  if (indeterminate) {
    els.taskBar.style.width = '30%';
  } else {
    const total = Math.max(0, Number(p.total) || 0);
    const done = Math.min(Math.max(0, Number(p.done) || 0), total);
    const percentValue = total ? Math.round((done / total) * 100) : 0;
    percent = `${percentValue}%`;
    els.taskBar.style.width = `${percentValue}%`;
  }

  els.taskLabel.textContent = label;
  els.taskPercent.textContent = percent;
  els.taskCancel.hidden = kind === 'create';
  els.taskCancel.disabled = state.cancelling;
  els.taskCancel.textContent = state.cancelling ? 'Cancelling…' : 'Cancel';
  updateStickyOffset();
}

function updateStickyOffset() {
  const header = els.taskPanel.closest('.main-top');
  const height = header ? header.offsetHeight : 52;
  document.documentElement.style.setProperty('--group-top', `${height}px`);
}

/* ------------------------------------------------------------------ */
/* Banner + toasts                                                     */
/* ------------------------------------------------------------------ */

function showBanner(message) {
  els.banner.hidden = false;
  els.banner.innerHTML = `
    <div class="banner-text">${esc(message)}</div>
    <div class="banner-actions">
      <button class="btn sm" data-banner="retry">Retry</button>
      <button class="btn sm ghost" data-banner="open">Open ChatGPT</button>
    </div>`;
  updateStickyOffset();
}

function hideBanner() {
  els.banner.hidden = true;
  els.banner.innerHTML = '';
  updateStickyOffset();
}

function toast(message, tone = 'info', timeout = 4200) {
  const node = document.createElement('div');
  node.className = `toast ${tone}`;
  node.innerHTML = `<span class="toast-dot"></span><span>${esc(message)}</span>`;
  els.toasts.appendChild(node);
  requestAnimationFrame(() => node.classList.add('show'));
  setTimeout(() => {
    node.classList.remove('show');
    setTimeout(() => node.remove(), 220);
  }, timeout);
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                             */
/* ------------------------------------------------------------------ */

function navItem(type, name, count, icon, projectId) {
  const active =
    state.filter.type === type && (type !== 'project' || state.filter.id === projectId);
  const dot =
    type === 'project'
      ? `<span class="project-dot" style="--h:${hueFor(projectId)}"></span>`
      : ICONS[icon] || ICONS.chat;
  const drop = type === 'project' ? ' data-drop="project"' : type === 'unsorted' ? ' data-drop="unsorted"' : '';
  return `
    <button class="nav-item${active ? ' active' : ''}" data-filter="${type}"${projectId ? ` data-project="${esc(projectId)}"` : ''}${drop}>
      ${dot}
      <span class="nav-name">${esc(name)}</span>
      <span class="count">${count.toLocaleString()}</span>
    </button>`;
}

function renderSidebar() {
  const activeChats = state.chats.filter((c) => !c.archived);
  const archivedCount = state.chats.length - activeChats.length;
  const unsorted = activeChats.filter((c) => !c.projectId && !c.isGpt).length;
  const gpt = activeChats.filter((c) => c.isGpt).length;

  const projectCounts = new Map();
  for (const c of activeChats) {
    if (c.projectId) projectCounts.set(c.projectId, (projectCounts.get(c.projectId) || 0) + 1);
  }

  const projects = state.projects
    .slice()
    .sort((a, b) => {
      const diff = (projectCounts.get(b.id) || 0) - (projectCounts.get(a.id) || 0);
      return diff || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });

  const scrollTop = els.sidebar.scrollTop;
  const scrollLeft = els.sidebar.scrollLeft;

  els.sidebar.innerHTML = `
    <nav class="nav">
      ${navItem('all', 'All chats', activeChats.length, 'chat')}
      ${navItem('unsorted', 'Unsorted', unsorted, 'inbox')}
      ${archivedCount ? navItem('archived', 'Archived', archivedCount, 'archive') : ''}
      <div class="nav-title">Projects</div>
      ${projects
        .map((p) => navItem('project', p.name, projectCounts.get(p.id) || 0, 'folder', p.id))
        .join('')}
      <button class="nav-item new-project" type="button" data-new-project data-drop="new" title="Create a project, or drop chats here">
        ${ICONS.plus}
        <span class="nav-name">New project</span>
      </button>
      ${gpt ? '<div class="nav-title">Other</div>' : ''}
      ${gpt ? navItem('gpt', 'Custom GPTs', gpt, 'spark') : ''}
    </nav>
    <div class="sidebar-foot">
      <span>${state.chats.length.toLocaleString()} chats cached locally</span>
      <span>${state.deep ? 'Deep scan enabled' : 'Fast scan'}</span>
    </div>`;

  els.sidebar.scrollTop = scrollTop;
  els.sidebar.scrollLeft = scrollLeft;
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

function matchesFilter(chat) {
  if (state.filter.type === 'archived') return chat.archived;
  if (chat.archived) return false;
  if (state.filter.type === 'unsorted') return !chat.projectId && !chat.isGpt;
  if (state.filter.type === 'gpt') return chat.isGpt;
  if (state.filter.type === 'project') return chat.projectId === state.filter.id;
  return true;
}

function matchesYear(chat) {
  if (!state.year) return true;
  const year = chatYear(chat);
  return year != null && String(year) === state.year;
}

function sortChats(a, b) {
  let diff = 0;
  if (state.sort === 'title') {
    diff = a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  } else if (state.sort === 'created') {
    diff = b.created - a.created;
  } else {
    diff = b.updated - a.updated;
  }
  if (!diff) diff = b.updated - a.updated;
  if (!diff) diff = a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  return diff;
}

function groupEl(item) {
  const node = document.createElement('div');
  node.className = `group ${item.type}${item.collapsed ? ' collapsed' : ''}`;
  node.dataset.group = item.key;
  node.setAttribute('role', 'button');
  node.tabIndex = 0;
  node.setAttribute('aria-expanded', String(!item.collapsed));
  node.innerHTML = `${ICONS.chevron}<span class="group-label">${esc(item.label)}</span><span class="group-count">${item.count.toLocaleString()}</span>`;
  return node;
}

function rowEl(chat) {
  const node = document.createElement('div');
  const selected = state.selected.has(chat.id);
  const pending = state.pendingIds.has(chat.id);
  node.className = `row${selected ? ' selected' : ''}${pending ? ' pending' : ''}`;
  node.dataset.id = chat.id;

  let pill = '';
  if (chat.projectId) {
    const project = projectOf(chat);
    pill = `<span class="pill project" style="--h:${hueFor(chat.projectId)}"><span class="pill-dot"></span><span class="pill-text">${esc(
      project ? project.name : 'Project',
    )}</span></span>`;
  } else if (chat.isGpt) {
    pill = '<span class="pill gpt">Custom GPT</span>';
  }
  if (chat.archived) pill += '<span class="pill archived">Archived</span>';

  const stamp = chat.updated || chat.created;
  node.draggable = true;
  node.innerHTML = `
    <label class="cb" title="Select chat">
      <input type="checkbox" data-select="${esc(chat.id)}"${selected ? ' checked' : ''} aria-label="Select chat">
      <span class="box"></span>
    </label>
    <div class="row-main">
      <div class="row-title" title="${esc(chat.title)}">${esc(chat.title)}</div>
      <div class="row-meta">${pill}<span title="${esc(fullDate(stamp))}">${esc(timeAgo(stamp))}</span></div>
    </div>
    <div class="row-actions">
      <button type="button" data-act="export" title="Export chat" aria-label="Export chat">${ICONS.download}</button>
      <button type="button" data-act="move" title="Move to project" aria-label="Move chat to project">${ICONS.move}</button>
      <button type="button" data-act="open" title="Open in ChatGPT" aria-label="Open chat">${ICONS.open}</button>
      <button type="button" data-act="delete" class="danger" title="Delete chat" aria-label="Delete chat">${ICONS.trash}</button>
    </div>`;
  return node;
}

function rebuildView({ keepScroll = false } = {}) {
  const scrollTop = keepScroll ? els.main.scrollTop : 0;
  const tokens = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let list = state.chats.filter(matchesFilter).filter(matchesYear);

  if (tokens.length) {
    list = list.filter((chat) => {
      const haystack = `${chat.title} ${projectName(chat)}`.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }

  list.sort(sortChats);

  state.view = list;
  state.renderPlan = buildRenderPlan(list);
  state.renderIndex = 0;
  state.lastName = null;
  state.lastIndex = -1;
  els.list.textContent = '';
  renderMore();
  requestAnimationFrame(fillViewport);
  updateResultCount();
  updateSelectionUI();
  updateCollapseToggle();
  renderEmpty();

  if (keepScroll) {
    els.main.scrollTop = scrollTop;
    requestAnimationFrame(() => {
      els.main.scrollTop = scrollTop;
    });
  }
}

function renderMore() {
  if (state.renderIndex >= state.renderPlan.length) return;
  const frag = document.createDocumentFragment();
  let rows = 0;

  while (state.renderIndex < state.renderPlan.length && rows < PAGE) {
    const item = state.renderPlan[state.renderIndex++];
    if (item.type === 'row') {
      frag.appendChild(rowEl(item.chat));
      rows++;
    } else {
      frag.appendChild(groupEl(item));
    }
  }

  els.list.appendChild(frag);
  updateSelectAllState();
}

function fillViewport() {
  if (state.renderIndex >= state.renderPlan.length) return;
  const nearBottom = els.sentinel.getBoundingClientRect().top < window.innerHeight + 800;
  if (!nearBottom) return;
  renderMore();
  requestAnimationFrame(fillViewport);
}

function updateCollapseToggle() {
  const groups = state.renderPlan.filter((item) => item.type !== 'row');
  const hasGroups = groups.length > 0;
  const anyExpanded = groups.some((item) => !state.collapsed.has(item.key));
  els.collapseToggle.disabled = !hasGroups;
  els.collapseToggle.classList.toggle('active', hasGroups && !anyExpanded);
  const label = anyExpanded ? 'Collapse all date groups' : 'Expand all date groups';
  els.collapseToggle.title = label;
  els.collapseToggle.setAttribute('aria-label', label);
  els.collapseToggle.setAttribute('aria-pressed', String(hasGroups && !anyExpanded));
}

function toggleGroup(key) {
  if (state.collapsed.has(key)) state.collapsed.delete(key);
  else state.collapsed.add(key);
  saveCollapsed();
  rebuildView({ keepScroll: true });
}

function toggleAllGroups() {
  const groups = state.renderPlan.filter((item) => item.type !== 'row');
  if (!groups.length) return;
  const anyExpanded = groups.some((item) => !state.collapsed.has(item.key));

  if (anyExpanded) {
    // Collapsing years is enough to hide months and rows. Clearing the month
    // keys means expanding a single year again shows all of its chats.
    const years = new Set();
    for (const chat of state.view) {
      const ts = chatDate(chat);
      years.add(`y:${ts ? new Date(ts).getFullYear() : 'undated'}`);
    }
    state.collapsed = years;
  } else {
    state.collapsed.clear();
  }

  saveCollapsed();
  rebuildView({ keepScroll: true });
}

function updateResultCount() {
  const shown = state.view.length.toLocaleString();
  const pool = state.chats.filter(matchesFilter).filter(matchesYear).length;
  if (state.query.trim()) {
    els.resultCount.textContent = `${shown} match${state.view.length === 1 ? '' : 'es'}`;
  } else {
    els.resultCount.textContent = `${shown} of ${pool.toLocaleString()} chats`;
  }
}

function renderEmpty() {
  const hasChats = state.chats.length > 0;
  if (state.view.length > 0) {
    els.empty.hidden = true;
    return;
  }
  els.empty.hidden = false;

  if (state.syncing && !hasChats) {
    els.empty.innerHTML = `<div class="spinner"></div><p>Loading your chats…</p>`;
    return;
  }

  if (!hasChats) {
    els.empty.innerHTML = `
      <div class="empty-icon">${ICONS.empty}</div>
      <h2>No chats loaded yet</h2>
      <p>Sign in at chatgpt.com, then hit refresh. Chats are read with your own browser session and stay in this browser.</p>
      <button class="btn" data-empty="refresh">Refresh chats</button>`;
    return;
  }

  if (state.query.trim()) {
    els.empty.innerHTML = `
      <div class="empty-icon">${ICONS.empty}</div>
      <h2>No matches</h2>
      <p>Nothing matches “${esc(state.query.trim())}” in this view.</p>`;
    return;
  }

  const label =
    state.filter.type === 'archived'
      ? 'archived chats'
      : state.filter.type === 'project'
        ? 'chats in this project'
        : 'chats here';
  els.empty.innerHTML = `
    <div class="empty-icon">${ICONS.empty}</div>
    <h2>No ${esc(label)}</h2>
    <p>Try another filter or run a deep scan from settings.</p>`;
}

/* ------------------------------------------------------------------ */
/* Selection                                                           */
/* ------------------------------------------------------------------ */

function updateSelectionUI() {
  const count = state.selected.size;
  els.selectionBar.hidden = count === 0;
  els.selectionCount.textContent = `${count.toLocaleString()} selected`;
  const archivedView = state.filter.type === 'archived';
  els.archiveBtn.hidden = archivedView;
  els.unarchiveBtn.hidden = !archivedView;

  for (const row of $$('.row', els.list)) {
    const on = state.selected.has(row.dataset.id);
    row.classList.toggle('selected', on);
    const box = $('input[data-select]', row);
    if (box) box.checked = on;
  }
  updateSelectAllState();
}

function updateSelectAllState() {
  if (!state.view.length) {
    els.selectAll.checked = false;
    els.selectAll.indeterminate = false;
    return;
  }
  let selected = 0;
  for (const chat of state.view) if (state.selected.has(chat.id)) selected++;
  els.selectAll.checked = selected === state.view.length;
  els.selectAll.indeterminate = selected > 0 && selected < state.view.length;
}

function toggleSelect(id, checked, shift) {
  const index = state.view.findIndex((c) => c.id === id);

  if (shift && state.lastIndex >= 0 && index >= 0) {
    const [from, to] = index < state.lastIndex ? [index, state.lastIndex] : [state.lastIndex, index];
    for (let i = from; i <= to; i++) {
      if (checked) state.selected.add(state.view[i].id);
      else state.selected.delete(state.view[i].id);
    }
  } else if (checked) {
    state.selected.add(id);
  } else {
    state.selected.delete(id);
  }

  state.lastIndex = index;
  updateSelectionUI();
}

function clearSelection() {
  state.selected.clear();
  state.lastIndex = -1;
  updateSelectionUI();
}

function openChat(id) {
  chrome.tabs.create({ url: `https://chatgpt.com/c/${encodeURIComponent(id)}` });
}

function markPending(ids) {
  state.pendingIds = new Set(ids);
  for (const row of $$('.row', els.list)) {
    if (state.pendingIds.has(row.dataset.id)) row.classList.add('pending');
  }
}

function clearPending() {
  state.pendingIds.clear();
  for (const row of $$('.row.pending', els.list)) row.classList.remove('pending');
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

function startAction(kind, ids) {
  if (!ids.length) return;
  if (state.syncing || state.busy || state.exporting || state.pendingExport) {
    busyError();
    return;
  }
  beginBusy(kind, '', ids.length);
  markPending(ids);

  if (!send({ type: 'action', kind, ids, accountId: state.accountId })) {
    state.busy = false;
    state.cancelling = false;
    state.actionProgress = null;
    clearPending();
    renderStatus();
    renderProgress();
    toast('Could not reach the background worker. Reload the extension and retry.', 'error');
  }
}

function finishAction(msg) {
  const kind = msg.kind;
  const succeeded = new Set(Array.isArray(msg.succeeded) ? msg.succeeded : []);
  const failed = Array.isArray(msg.failed) ? msg.failed : [];

  state.busy = false;
  state.cancelling = false;
  state.actionProgress = null;
  clearPending();

  if (kind === 'delete') {
    state.chats = state.chats.filter((c) => !succeeded.has(c.id));
  } else if (kind === 'move') {
    if (msg.project) acceptProject(msg.project);
    const destination = msg.projectId || null;
    state.chats = state.chats.map((c) =>
      succeeded.has(c.id)
        ? { ...c, projectId: destination, gizmoId: destination, isGpt: destination ? false : c.isGpt }
        : c,
    );
  } else {
    state.chats = state.chats.map((c) => (succeeded.has(c.id) ? { ...c, archived: kind === 'archive' } : c));
  }

  for (const id of succeeded) state.selected.delete(id);

  saveCache();
  renderYearOptions();
  renderSidebar();
  rebuildView();
  renderStatus();
  renderProgress();

  const n = succeeded.size;
  if (n) {
    const destinationName = msg.project
      ? msg.project.name
      : (state.projects.find((p) => p.id === msg.projectId) || {}).name || 'Unsorted';
    const verb =
      kind === 'delete'
        ? 'deleted'
        : kind === 'archive'
          ? 'archived'
          : kind === 'move'
            ? `moved to ${destinationName}`
            : 'unarchived';
    toast(
      `${n.toLocaleString()} chat${n === 1 ? '' : 's'} ${verb}${msg.cancelled ? ' (stopped early)' : ''}`,
      failed.length ? 'warn' : 'success',
    );
  }
  if (failed.length) {
    const first = failed[0] && failed[0].error ? failed[0].error : 'Unknown error';
    toast(`${failed.length.toLocaleString()} failed — ${first}`, 'error', 7000);
  }
  if (!n && !failed.length) toast(msg.cancelled ? 'Stopped' : 'Nothing to do', 'info', 2200);
}

function chatById(id) {
  return state.chats.find((c) => c.id === id) || null;
}

function chatTitle(id) {
  const chat = chatById(id);
  return chat ? chat.title : id;
}

function beginBusy(kind, label, total = 1) {
  state.busy = true;
  state.cancelling = false;
  state.actionProgress = { kind, label, done: 0, total };
  renderStatus();
  renderProgress();
}

function startMove(ids, projectId, newProjectName) {
  if (!ids.length) return;
  if (state.syncing || state.busy || state.exporting || state.pendingExport) {
    busyError();
    return;
  }

  const destination = projectId || null;
  const actual = ids.filter((id) => {
    const chat = chatById(id);
    if (!chat) return false;
    return (chat.projectId || null) !== destination || !!newProjectName;
  });

  if (!actual.length) {
    toast('Those chats are already there', 'info', 2600);
    return;
  }

  beginBusy('move', '', actual.length);
  markPending(actual);
  if (
    !send({
      type: 'move',
      ids: actual,
      projectId: destination,
      newProjectName: newProjectName || '',
      accountId: state.accountId,
    })
  ) {
    state.busy = false;
    state.cancelling = false;
    state.actionProgress = null;
    clearPending();
    renderStatus();
    renderProgress();
    toast('Could not reach the background worker. Reload the extension and retry.', 'error');
  }
}

function createProjectOnly(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return;
  if (state.syncing || state.busy || state.exporting || state.pendingExport) {
    busyError();
    return;
  }
  beginBusy('create', '', 1);
  if (!send({ type: 'create-project', name: trimmed, accountId: state.accountId })) {
    state.busy = false;
    state.cancelling = false;
    state.actionProgress = null;
    renderStatus();
    renderProgress();
    toast('Could not reach the background worker. Reload the extension and retry.', 'error');
  }
}

function moveOption(value, name, hint, projectId, checked) {
  return `
    <label class="move-option${value === '__new' ? ' new' : ''}">
      <input type="radio" name="moveDest" value="${esc(value)}"${checked ? ' checked' : ''}>
      ${
        projectId
          ? `<span class="project-dot" style="--h:${hueFor(projectId)}"></span>`
          : '<span class="move-bullet"></span>'
      }
      <span class="move-name">${esc(name)}</span>
      ${hint ? `<span class="move-hint">${esc(hint)}</span>` : ''}
    </label>`;
}

function openMoveDialog(ids, { newOnly = false } = {}) {
  if (state.syncing || state.busy || state.exporting || state.pendingExport) {
    busyError();
    return;
  }

  const clean = [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => chatById(id));
  const count = clean.length;
  const projects = state.projects
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  state.move = { ids: clean, newOnly };

  els.moveTitle.textContent = newOnly
    ? 'New project'
    : count === 1
      ? 'Move this chat'
      : `Move ${count.toLocaleString()} chats`;
  els.moveText.textContent = newOnly
    ? count
      ? `Create a project and move ${count === 1 ? 'this chat' : `these ${count.toLocaleString()} chats`} into it.`
      : 'Create a new project in ChatGPT. It will appear in your sidebar.'
    : 'Pick a destination, or drag chat rows straight onto a project in the sidebar.';

  els.moveIcon.innerHTML = newOnly ? ICONS.plus : ICONS.move;
  els.moveIcon.classList.toggle('new', newOnly);

  const showUnsorted = !newOnly && clean.some((id) => (chatById(id) || {}).projectId);
  const options = [];
  if (!newOnly) {
    if (showUnsorted) {
      options.push(moveOption('__unsorted', 'Unsorted', 'Remove from project', null, false));
    }
    for (const project of projects) {
      options.push(moveOption(project.id, project.name, '', project.id, false));
    }
    options.push(moveOption('__new', 'New project…', 'Create and move', null, false));
  }
  els.moveList.innerHTML = options.join('');
  els.moveList.hidden = newOnly;

  els.moveNewWrap.hidden = !newOnly;
  els.moveNewName.value = '';

  const gptCount = clean.filter((id) => (chatById(id) || {}).isGpt).length;
  els.moveNote.hidden = !gptCount;
  if (gptCount) {
    els.moveNote.textContent =
      gptCount === 1
        ? 'This chat was created with a Custom GPT. Moving it into a project turns it into a standard chat.'
        : `${gptCount} of these chats were created with a Custom GPT. Moving them into a project turns them into standard chats.`;
  }

  updateMoveConfirmState();
  els.moveBackdrop.hidden = false;
  requestAnimationFrame(() => els.moveBackdrop.classList.add('open'));
  setTimeout(() => {
    if (newOnly) {
      els.moveNewName.focus();
    } else {
      const first = els.moveList.querySelector('input[name="moveDest"]');
      if (first) first.focus();
    }
  }, 45);
}

function updateMoveConfirmState() {
  const move = state.move;
  if (!move) return;
  const selected = els.moveList.querySelector('input[name="moveDest"]:checked');
  const isNew = move.newOnly || (selected && selected.value === '__new');
  const needsName = !!isNew;
  if (!move.newOnly) els.moveNewWrap.hidden = !isNew;
  const hasName = els.moveNewName.value.trim().length > 0;

  els.moveConfirm.textContent = isNew
    ? move.ids.length
      ? 'Create & move'
      : 'Create project'
    : move.ids.length === 1
      ? 'Move chat'
      : 'Move chats';
  els.moveConfirm.disabled = move.newOnly ? !hasName : !selected || (needsName && !hasName);
}

function hideMoveDialog() {
  if (els.moveBackdrop.hidden) return;
  els.moveBackdrop.classList.remove('open');
  state.move = null;
  setTimeout(() => {
    els.moveBackdrop.hidden = true;
  }, 150);
}

function submitMoveDialog() {
  const move = state.move;
  if (!move) return;

  const selected = els.moveList.querySelector('input[name="moveDest"]:checked');
  const isNew = move.newOnly || (selected && selected.value === '__new');
  const name = els.moveNewName.value.trim();

  if (isNew && !name) {
    els.moveNewName.focus();
    return;
  }
  if (!move.newOnly && !selected) return;

  const destination =
    !isNew && selected && selected.value !== '__unsorted' ? selected.value : null;
  const ids = move.ids;
  hideMoveDialog();

  if (isNew && !ids.length) createProjectOnly(name);
  else if (isNew) startMove(ids, null, name);
  else startMove(ids, destination, '');
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

function sanitizeFilename(title, fallback) {
  let base = String(title || '')
    .normalize('NFKC')
    .replace(/[<>:"\/\\|?*\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  if (base.length > 80) base = base.slice(0, 80).trim();
  if (!base) base = `chat-${fallback || 'export'}`;
  return base;
}

function codeFence(text) {
  let longest = 0;
  for (const match of String(text).matchAll(/`+/g)) {
    longest = Math.max(longest, match[0].length);
  }
  return '`'.repeat(Math.max(3, longest + 1));
}

function markdownForConversation(conversation, chat) {
  const title = conversation.title || chatTitle(chat.id);
  const lines = [`# ${title}`, ''];
  const meta = [
    `- Source: https://chatgpt.com/c/${conversation.id}`,
    `- Exported: ${new Date().toISOString().slice(0, 10)}`,
  ];
  if (chat.projectId) {
    const project = projectOf(chat);
    if (project && project.name) meta.push(`- Project: ${project.name}`);
  }
  lines.push(...meta, '', '---', '');

  for (const message of conversation.messages) {
    const speaker = message.role === 'user' ? 'You' : 'ChatGPT';
    lines.push(`## ${speaker}`, '');
    if (message.contentType === 'code') {
      const fence = codeFence(message.text);
      lines.push(`${fence}${message.language || ''}`, String(message.text).trim(), fence, '');
    } else {
      lines.push(String(message.text).trim(), '');
    }
  }
  return lines.join('\n');
}

function downloadMarkdown(conversation, chat) {
  const markdown = markdownForConversation(conversation, chat);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const filename = `${sanitizeFilename(conversation.title || chat.title, conversation.id)}.md`;
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(`Downloaded ${filename}`, 'success', 4200);
}

function openPrintView(conversation, chat) {
  if (typeof BroadcastChannel !== 'function') {
    toast('The print view is not available in this browser.', 'error', 6000);
    return;
  }

  const token =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const channel = new BroadcastChannel(`chat-manager-print-${token}`);
  let sent = false;
  const closeTimer = setTimeout(() => channel.close(), 120000);
  channel.onmessage = (event) => {
    const data = event.data;
    if (!data || data.type !== 'ready' || sent) return;
    sent = true;
    const project = chat.projectId ? projectOf(chat) : null;
    channel.postMessage({
      type: 'data',
      payload: {
        id: conversation.id,
        title: conversation.title || chat.title,
        projectName: project ? project.name : '',
        exportedAt: new Date().toISOString(),
        sourceUrl: `https://chatgpt.com/c/${conversation.id}`,
        messages: conversation.messages,
      },
    });
  };

  chrome.tabs
    .create({ url: chrome.runtime.getURL(`print.html#${encodeURIComponent(token)}`) })
    .then(() => {
      toast('Print view opened. Choose “Save as PDF” in the print dialog.', 'info', 5200);
    })
    .catch(() => {
      clearTimeout(closeTimer);
      channel.close();
      toast('Could not open the print view.', 'error', 6000);
    });
}

function finishExport(pending, conversation) {
  if (!conversation || !Array.isArray(conversation.messages)) {
    toast('ChatGPT returned an unexpected export response.', 'error', 7000);
    return;
  }
  const chat = chatById(pending.id);
  if (!chat) {
    toast('That chat is no longer in the current list. Refresh and try again.', 'error', 6000);
    return;
  }
  if (pending.mode === 'markdown') downloadMarkdown(conversation, chat);
  else openPrintView(conversation, chat);
}

function openExportDialog(id) {
  if (state.syncing || state.busy || state.exporting || state.pendingExport || state.identityPending) {
    busyError();
    return;
  }
  const chat = chatById(id);
  if (!chat) return;
  state.exportId = id;
  els.exportIcon.innerHTML = ICONS.download;
  els.exportChatTitle.textContent = chat.title;
  els.exportChatTitle.title = chat.title;
  els.exportBackdrop.hidden = false;
  requestAnimationFrame(() => els.exportBackdrop.classList.add('open'));
  setTimeout(() => els.exportMarkdown.focus(), 45);
}

function closeExportDialog() {
  if (els.exportBackdrop.hidden) return;
  els.exportBackdrop.classList.remove('open');
  state.exportId = '';
  setTimeout(() => {
    els.exportBackdrop.hidden = true;
  }, 150);
}

function startExport(mode) {
  const id = state.exportId;
  closeExportDialog();
  if (!id) return;
  if (state.syncing || state.busy || state.exporting || state.pendingExport) {
    busyError();
    return;
  }
  if (!state.accountId) {
    toast('Your ChatGPT account could not be verified. Refresh, then try again.', 'error', 6000);
    return;
  }
  state.pendingExport = { id, mode };
  state.exporting = true;
  renderStatus();
  if (!send({ type: 'export-chat', id, accountId: state.accountId })) {
    state.pendingExport = null;
    state.exporting = false;
    renderStatus();
    toast('Could not reach the background worker. Reload the extension and retry.', 'error', 7000);
  }
}

function startRowDrag(event) {
  const row = event.target.closest('.row');
  if (!row) return;
  if (event.target.closest('button, input, .cb')) {
    event.preventDefault();
    return;
  }

  const id = row.dataset.id;
  if (!state.selected.has(id)) {
    state.selected.clear();
    state.selected.add(id);
    updateSelectionUI();
  }

  state.dragIds = [...state.selected].filter((selectedId) =>
    state.view.some((chat) => chat.id === selectedId),
  );
  if (!state.dragIds.length) state.dragIds = [id];

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', state.dragIds.join('\n'));
  }

  for (const node of $$('.row', els.list)) {
    if (state.selected.has(node.dataset.id)) node.classList.add('dragging');
  }
  document.body.classList.add('dragging-chats');
}

function endRowDrag() {
  state.dragIds = [];
  document.body.classList.remove('dragging-chats');
  for (const node of $$('.row.dragging', els.list)) node.classList.remove('dragging');
  for (const node of $$('.drop-hover', els.sidebar)) node.classList.remove('drop-hover');
}

async function requestDelete(ids) {
  if (!ids.length) return;
  if (state.syncing || state.busy || state.exporting || state.pendingExport) {
    busyError();
    return;
  }

  const titles = ids.slice(0, 4).map(chatTitle);
  const more = ids.length - titles.length;

  const ok = await confirmDialog({
    title: ids.length === 1 ? 'Delete this chat?' : `Delete ${ids.length.toLocaleString()} chats?`,
    message:
      ids.length === 1
        ? 'It will be permanently removed from your ChatGPT history. This cannot be undone.'
        : `They will be permanently removed from your ChatGPT history. This cannot be undone.`,
    details: titles,
    more: more > 0 ? `+ ${more.toLocaleString()} more` : '',
    confirmText: ids.length === 1 ? 'Delete chat' : `Delete ${ids.length.toLocaleString()} chats`,
    danger: true,
  });

  if (ok) startAction('delete', ids);
}

let modalResolve = null;

function confirmDialog({ title, message, details = [], more = '', confirmText = 'Delete', danger = true }) {
  return new Promise((resolve) => {
    if (modalResolve) {
      const previous = modalResolve;
      modalResolve = null;
      previous(false);
    }
    modalResolve = resolve;

    els.modalTitle.textContent = title;
    els.modalText.textContent = message;
    els.modalIcon.innerHTML = danger ? ICONS.trash : ICONS.shield;
    els.modalIcon.classList.toggle('danger', danger);
    els.modalConfirm.textContent = confirmText;
    els.modalConfirm.className = danger ? 'btn danger' : 'btn';
    els.modalDetails.innerHTML = '';

    for (const line of details) {
      const row = document.createElement('div');
      row.textContent = line;
      els.modalDetails.appendChild(row);
    }
    if (more) {
      const row = document.createElement('div');
      row.className = 'more';
      row.textContent = more;
      els.modalDetails.appendChild(row);
    }
    els.modalDetails.hidden = details.length === 0 && !more;

    els.modalBackdrop.hidden = false;
    requestAnimationFrame(() => els.modalBackdrop.classList.add('open'));
    setTimeout(() => els.modalConfirm.focus(), 40);
  });
}

function closeModal(result) {
  if (!modalResolve) return;
  const resolve = modalResolve;
  modalResolve = null;
  els.modalBackdrop.classList.remove('open');
  setTimeout(() => {
    els.modalBackdrop.hidden = true;
  }, 150);
  resolve(result);
}

/* ------------------------------------------------------------------ */
/* Settings popover                                                    */
/* ------------------------------------------------------------------ */

function showSettings() {
  els.settingsPop.hidden = false;
  els.settingsBtn.setAttribute('aria-expanded', 'true');
  els.deepScanToggle.checked = state.settings.deepScan;
}

function hideSettings() {
  els.settingsPop.hidden = true;
  els.settingsBtn.setAttribute('aria-expanded', 'false');
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

function isTyping() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function bindEvents() {
  // Sidebar filters
  els.sidebar.addEventListener('click', (event) => {
    if (event.target.closest('[data-new-project]')) {
      openMoveDialog(state.selected.size ? [...state.selected] : [], { newOnly: true });
      return;
    }
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    const type = button.dataset.filter;
    state.filter = type === 'project' ? { type, id: button.dataset.project } : { type };
    state.selected.clear();
    state.lastIndex = -1;
    renderSidebar();
    renderYearOptions();
    rebuildView();
    els.main.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Drag chats onto a project or onto "New project".
  els.sidebar.addEventListener('dragover', (event) => {
    const target = event.target.closest('[data-drop]');
    if (!target || !state.dragIds.length) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (!target.classList.contains('drop-hover')) {
      for (const node of $$('.drop-hover', els.sidebar)) node.classList.remove('drop-hover');
      target.classList.add('drop-hover');
    }
  });

  els.sidebar.addEventListener('dragleave', (event) => {
    const target = event.target.closest('[data-drop]');
    if (target && !target.contains(event.relatedTarget)) target.classList.remove('drop-hover');
  });

  els.sidebar.addEventListener('drop', (event) => {
    const target = event.target.closest('[data-drop]');
    if (!target) return;
    event.preventDefault();
    const dropped = state.dragIds.length
      ? [...state.dragIds]
      : String((event.dataTransfer && event.dataTransfer.getData('text/plain')) || '')
          .split('\n')
          .filter(Boolean);
    endRowDrag();
    if (!dropped.length) return;

    if (target.dataset.drop === 'project') {
      const projectId = target.dataset.project || null;
      if (projectId) startMove(dropped, projectId, '');
    } else if (target.dataset.drop === 'unsorted') {
      startMove(dropped, null, '');
    } else if (target.dataset.drop === 'new') {
      openMoveDialog(dropped, { newOnly: true });
    }
  });

  // List interactions
  els.list.addEventListener('click', (event) => {
    const group = event.target.closest('[data-group]');
    if (group) {
      event.preventDefault();
      toggleGroup(group.dataset.group);
      return;
    }

    const action = event.target.closest('[data-act]');
    const row = event.target.closest('.row');
    if (!row) return;
    const id = row.dataset.id;

    if (action) {
      event.preventDefault();
      event.stopPropagation();
      if (action.dataset.act === 'open') openChat(id);
      if (action.dataset.act === 'export') openExportDialog(id);
      if (action.dataset.act === 'move') openMoveDialog([id]);
      if (action.dataset.act === 'delete') requestDelete([id]);
      return;
    }
    if (event.target.closest('.cb')) return;
    openChat(id);
  });

  els.list.addEventListener('keydown', (event) => {
    const group = event.target.closest('[data-group]');
    if (!group) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleGroup(group.dataset.group);
    }
  });

  els.list.addEventListener('dragstart', startRowDrag);
  els.list.addEventListener('dragend', endRowDrag);

  els.list.addEventListener('change', (event) => {
    const box = event.target.closest('input[data-select]');
    if (!box) return;
    toggleSelect(box.dataset.select, box.checked, event.shiftKey);
  });

  // Select all
  els.selectAll.addEventListener('change', () => {
    const on = els.selectAll.checked;
    for (const chat of state.view) {
      if (on) state.selected.add(chat.id);
      else state.selected.delete(chat.id);
    }
    state.lastIndex = -1;
    updateSelectionUI();
  });

  // Selection bar
  els.selectionBar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-bulk]');
    if (!button) return;
    const action = button.dataset.bulk;
    const ids = [...state.selected];
    if (action === 'clear') clearSelection();
    else if (action === 'delete') requestDelete(ids);
    else if (action === 'move') openMoveDialog(ids);
    else if (action === 'archive') startAction('archive', ids);
    else if (action === 'unarchive') startAction('unarchive', ids);
  });

  // Search
  let searchTimer = 0;
  els.search.addEventListener('input', () => {
    state.query = els.search.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      rebuildView();
      updateResultCount();
    }, 60);
  });

  els.search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      els.search.value = '';
      state.query = '';
      rebuildView();
    }
  });

  // Sort
  els.sortSelect.addEventListener('change', () => {
    state.sort = els.sortSelect.value;
    try {
      localStorage.setItem('chat-manager-sort', state.sort);
    } catch {
      // Ignore.
    }
    renderYearOptions();
    rebuildView();
  });

  els.yearSelect.addEventListener('change', () => {
    state.year = els.yearSelect.value;
    state.selected.clear();
    state.lastIndex = -1;
    rebuildView();
    els.main.scrollTo({ top: 0, behavior: 'smooth' });
  });

  els.collapseToggle.addEventListener('click', () => toggleAllGroups());

  // Refresh
  els.refreshBtn.addEventListener('click', () => refresh());

  els.taskCancel.addEventListener('click', () => {
    if (!(state.syncing || state.busy) || state.cancelling) return;
    state.cancelling = true;
    if (!send({ type: 'cancel' })) {
      state.cancelling = false;
      toast('Could not reach the background worker. Reload the extension and retry.', 'error');
    }
    renderStatus();
    renderProgress();
  });

  // Banner actions
  els.banner.addEventListener('click', (event) => {
    const button = event.target.closest('[data-banner]');
    if (!button) return;
    if (button.dataset.banner === 'retry') refresh();
    if (button.dataset.banner === 'open') chrome.tabs.create({ url: 'https://chatgpt.com/' });
  });

  // Empty state
  els.empty.addEventListener('click', (event) => {
    if (event.target.closest('[data-empty="refresh"]')) refresh();
  });

  // Settings
  els.settingsBtn.addEventListener('click', () => {
    if (els.settingsPop.hidden) showSettings();
    else hideSettings();
  });

  els.deepScanToggle.addEventListener('change', () => {
    state.settings.deepScan = els.deepScanToggle.checked;
    saveSettings();
    toast('Re-sync to apply the new scan mode', 'info', 3000);
  });

  els.resyncBtn.addEventListener('click', () => {
    hideSettings();
    refresh();
  });

  els.clearCacheBtn.addEventListener('click', async () => {
    hideSettings();
    const ok = await confirmDialog({
      title: 'Clear cached chats?',
      message: 'This only clears the local cache. Your ChatGPT chats are not touched. You can sync again any time.',
      confirmText: 'Clear cache',
      danger: false,
    });
    if (!ok) return;
    try {
      await chrome.storage.local.remove([CACHE_KEY, LEGACY_CACHE_KEY]);
    } catch {
      // Ignore.
    }
    state.chats = [];
    state.projects = [];
    state.accountId = '';
    state.syncedAt = 0;
    state.selected.clear();
    renderYearOptions();
    renderSidebar();
    rebuildView();
    renderStatus();
    renderEmpty();
    toast('Local cache cleared', 'info');
  });

  document.addEventListener('click', (event) => {
    if (els.settingsPop.hidden) return;
    if (event.target.closest('#settingsPop') || event.target.closest('#settingsBtn')) return;
    hideSettings();
  });

  // Modal
  els.modalCancel.addEventListener('click', () => closeModal(false));
  els.modalConfirm.addEventListener('click', () => closeModal(true));
  els.modalBackdrop.addEventListener('click', (event) => {
    if (event.target === els.modalBackdrop) closeModal(false);
  });

  // Move dialog
  els.moveCancel.addEventListener('click', () => hideMoveDialog());
  els.moveConfirm.addEventListener('click', () => submitMoveDialog());
  els.moveBackdrop.addEventListener('click', (event) => {
    if (event.target === els.moveBackdrop) hideMoveDialog();
  });
  els.moveList.addEventListener('change', () => updateMoveConfirmState());
  els.moveNewName.addEventListener('input', () => updateMoveConfirmState());
  els.moveNewName.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitMoveDialog();
    }
  });

  // Export dialog
  els.exportCancel.addEventListener('click', () => closeExportDialog());
  els.exportBackdrop.addEventListener('click', (event) => {
    if (event.target === els.exportBackdrop) closeExportDialog();
  });
  els.exportMarkdown.addEventListener('click', () => startExport('markdown'));
  els.exportPdf.addEventListener('click', () => startExport('pdf'));

  // Keyboard shortcuts
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!els.exportBackdrop.hidden) {
        event.preventDefault();
        closeExportDialog();
        return;
      }
      if (!els.moveBackdrop.hidden) {
        event.preventDefault();
        hideMoveDialog();
        return;
      }
      if (!els.modalBackdrop.hidden) {
        event.preventDefault();
        closeModal(false);
        return;
      }
      if (!els.settingsPop.hidden) {
        hideSettings();
        return;
      }
      if (state.selected.size) {
        clearSelection();
        return;
      }
      if (state.query) {
        els.search.value = '';
        state.query = '';
        rebuildView();
      }
      return;
    }

    if (!els.modalBackdrop.hidden || !els.moveBackdrop.hidden || !els.exportBackdrop.hidden) return;
    if (isTyping()) return;

    if (event.key === '/') {
      event.preventDefault();
      els.search.focus();
      return;
    }
    if (event.key === 'r' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      refresh();
      return;
    }
    if (
      event.key.toLowerCase() === 'm' &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      state.selected.size
    ) {
      event.preventDefault();
      openMoveDialog([...state.selected]);
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      for (const chat of state.view) state.selected.add(chat.id);
      updateSelectionUI();
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && state.selected.size) {
      event.preventDefault();
      requestDelete([...state.selected]);
    }
  });

  // Undo accidental close of the page mid-sync is handled by the worker.
  window.addEventListener('resize', updateStickyOffset);

  // Re-verify the active ChatGPT account while the manager stays open, so a
  // session switch or sign-out clears the displayed history without requiring
  // a manual refresh.
  let accountCheckTimer = 0;
  const scheduleAccountCheck = (delay = 300) => {
    clearTimeout(accountCheckTimer);
    accountCheckTimer = setTimeout(() => checkActiveAccount(), delay);
  };
  setInterval(() => {
    checkActiveAccount();
  }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) scheduleAccountCheck(0);
  });
  window.addEventListener('focus', () => scheduleAccountCheck(0));
  if (chrome.tabs && chrome.tabs.onUpdated) {
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (!changeInfo.url && changeInfo.status !== 'complete') return;
      if (tab && typeof tab.url === 'string' && tab.url.startsWith('https://chatgpt.com')) {
        scheduleAccountCheck(600);
      }
    });
  }

  window.addEventListener('pagehide', () => {
    state.unloaded = true;
  });

  window.addEventListener('pageshow', () => {
    if (state.unloaded) {
      state.unloaded = false;
      if (!state.port) connect();
      checkActiveAccount();
    }
  });
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

function setupObserver() {
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        renderMore();
        requestAnimationFrame(fillViewport);
      }
    },
    { root: els.main, rootMargin: '900px 0px' },
  );
  observer.observe(els.sentinel);
}

async function init() {
  await loadSettings();
  loadCollapsed();
  bindEvents();
  setupObserver();

  try {
    const stored = localStorage.getItem('chat-manager-sort');
    if (stored === 'created' || stored === 'title' || stored === 'updated') {
      state.sort = stored;
      els.sortSelect.value = stored;
    }
  } catch {
    // Ignore.
  }

  const cached = await readCache();
  connect();
  renderSidebar();
  rebuildView();
  renderStatus();
  renderProgress();

  if (!cached) {
    refresh();
    return;
  }

  // A saved cache is only shown when the current ChatGPT account matches the
  // account that produced it. If identity cannot be confirmed, drop it.
  els.statusLine.textContent = 'Checking saved chats…';
  const accountId = await resolveIdentity();
  if (accountId && accountId === cached.accountId) {
    applyCache(cached);
    refresh(accountId);
    return;
  }

  await purgeCache();
  refresh();
}

init();


