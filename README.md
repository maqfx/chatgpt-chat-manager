# ChatGPT Chat Manager

**One fast window for your entire ChatGPT history.** Browse, search, filter, organize into Projects, export a clean copy, and bulk-archive or delete chats – without scrolling the sidebar.

![ChatGPT Chat Manager dashboard](screenshots/dashboard.png)

![Version](https://img.shields.io/badge/version-1.2.1-2ea44f)
![License](https://img.shields.io/badge/license-MIT-blue)
![Chrome](https://img.shields.io/badge/Chrome-116%2B-4285F4?logo=googlechrome&logoColor=white)
![No dependencies](https://img.shields.io/badge/dependencies-none-success)

> **Unofficial project.** Not affiliated with, endorsed by, or sponsored by OpenAI. ChatGPT Chat Manager talks to ChatGPT's internal web endpoints using your existing browser session. Those endpoints are undocumented and can change without notice.

---

## Why

ChatGPT's own sidebar is fine for the last twenty chats and painful for the rest. This extension loads your full history into a dedicated tab, shows which Project or Custom GPT each chat belongs to, and gives you the tools to actually clean it up.

- Everything in one list – Recents, every Project, archived chats, and Custom GPT chats.
- Instant search and filters, not a conversation-by-conversation hunt.
- Safe bulk actions with visible progress and a real confirmation step.
- Export any chat as Markdown or a print-ready PDF view.
- Local-only. No developer account, no server, no analytics.

## Features

### Find anything

- **Full history sync** – paginated from ChatGPT, not just what the sidebar renders.
- **Instant search** – matches chat titles and project names as you type.
- **Year filter** – jump to a year from the toolbar, with counts for the active filter.
- **Year → month tree** – collapsible date groups for “Recently updated” and “Recently created”, plus a collapse-all toggle.
- **Filters** – All, Unsorted, Archived, per-project, and Custom GPTs.
- **Deep project scan** – also finds chats ChatGPT hides from Recents because their Project is pinned.

### Organize into Projects

- **Drag and drop** chat rows onto a Project, **Unsorted**, or **New project** in the sidebar. Multi-selected chats drag together.
- **Move dialog** from the row menu, the bulk bar, or the `m` shortcut.
- **Create a project** directly from the dialog, with or without chats selected.
- **Stable project colors** so each Project is easy to spot in the list and sidebar.

### Export any chat

- **Download Markdown** – saves the full conversation as a `.md` file with a title, source link, date, and Project metadata.
- **Print / Save as PDF** – opens a clean print view, then choose **Save as PDF** in Chrome's print dialog.
- **Fetched on demand** – messages are read from ChatGPT only when you export and are never added to the local cache.
- **Readable formatting** – headings, lists, tables, code blocks, quotes, and links render cleanly in the print view.
- **Text-first** – image and attachment references are shown as placeholders; binary files are not downloaded yet.

### Clean up safely

- **Multi-select** – click, shift-click for ranges, or select all.
- **Archive / unarchive** individual chats or a selection.
- **Bulk delete** with a confirmation dialog that lists what will be removed.
- **Live task panel** – count, percentage, colored progress, dimmed rows, and a tab-title indicator when the window is in the background.
- **Cancel** the remaining work in the middle of a bulk action.
- **Undo is not offered for deletes** – ChatGPT receives the same soft delete its own UI performs.

### Built to stay local

- Chat metadata is cached in `chrome.storage.local` for instant loads.
- The cache is tied to the signed-in ChatGPT account and is not shown to a different account.
- Message bodies are fetched only when you export a chat and are not stored in the cache.
- Incremental rendering for very large histories.
- Keyboard shortcuts, dark mode, and a proper full-page tab.
- No build step, no dependencies, no remote code.

## Screenshots

Screenshots use demo data.

![Moving chats into a project](screenshots/move.png)

![Exporting a chat](screenshots/export.png)

![Bulk action progress](screenshots/progress.png)

## Install

Requires Chrome 116+ or any Chromium browser (Edge, Brave, Arc…). You must be signed in at <https://chatgpt.com> in the same browser profile.

### Chrome Web Store

The store listing is being finalized. Until it is public, use the source install below.

<!-- Add the Chrome Web Store URL here once the listing is live. -->

### From source

1. Download the latest release ZIP from [Releases](../../releases/latest).
2. Unzip it to a folder you want to keep.
3. Open `chrome://extensions`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and select the unzipped folder.
6. Pin the extension, then click its toolbar icon.

> The first sync may briefly open a background `chatgpt.com` tab when Chrome blocks the extension's direct API requests (usually Cloudflare). The tab closes automatically afterward.

## Usage

1. Open the extension. The first sync fetches your chat history and Projects.
2. Search by title, or narrow the list with the sidebar filters and the year dropdown.
3. Click a year or month header to collapse it. Use the toolbar toggle to collapse or expand everything.
4. Select chats, then move, archive, or delete them from the bar at the bottom.
5. Drag one or more rows onto a Project in the sidebar for the fastest move.
6. Hover a row and click the download icon to export that chat as Markdown or a print-ready PDF view.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `/` | Focus search |
| `Esc` | Close dialog / clear selection / clear search |
| `r` | Refresh |
| `m` | Move selected chats to a project |
| `Ctrl/Cmd + A` | Select all visible chats |
| `Delete` | Delete selected chats |
| Shift-click a checkbox | Select a range |

## How it works

The extension uses ChatGPT's own internal web endpoints with your existing session:

- `GET /api/auth/session` – reads the session access token
- `GET /backend-api/conversations` – paginated chat list (active and archived)
- `GET /backend-api/gizmos/snorlax/sidebar` – your Projects
- `GET /backend-api/gizmos/{id}/conversations` – chats inside a Project (deep scan)
- `POST /backend-api/projects` – `{ name, instructions: "" }` creates a Project
- `GET /backend-api/conversation/{id}` – full conversation, fetched only when you export a chat
- `PATCH /backend-api/conversation/{id}` – `{ is_visible: false }` to delete, `{ is_archived: true|false }` to archive/unarchive, `{ gizmo_id }` to move into or out of a Project

Requests are made from the extension's service worker. If ChatGPT/Cloudflare rejects them, the extension retries once from the context of a real `chatgpt.com` tab.

**Deleting here is the same soft delete ChatGPT's own UI performs.** It removes the chat from your history; it is not a separate hidden hard-delete API. Moving a chat uses the same `gizmo_id` operation as ChatGPT's own “Move to project”.

## Privacy

- Chats are fetched directly from `chatgpt.com` using your own logged-in session.
- Chat metadata is cached locally in `chrome.storage.local`: chat IDs, titles, created and updated dates, archived state, and Project or Custom GPT names and IDs.
- Message bodies and attachments are not stored in the cache. When you export a chat, its messages are fetched from ChatGPT on demand to build the Markdown file or print view and are not written to extension storage.
- The cache is tied to the account that produced it and is shown only after the current ChatGPT account is confirmed. If the account cannot be confirmed, the saved cache is discarded rather than displayed. While the manager stays open, it re-checks the active account and clears the displayed history on an account switch or sign-out.
- UI preferences are stored locally in the extension.
- The access token is held in memory only and is never written to disk or sent anywhere except to `chatgpt.com`.
- No analytics, telemetry, remote server, or third-party code.

See [PRIVACY.md](PRIVACY.md) for the full policy.

## Limitations

- **Internal endpoints.** OpenAI can change or block them at any time. The extension may stop working until the crawler is updated.
- **Moving a Custom GPT chat into a Project turns it into a standard chat.** ChatGPT keeps the GPT association in the same `gizmo_id` field. Regular project chats can be moved back to **Unsorted**.
- **Deletes are permanent.** They use ChatGPT's soft delete and cannot be undone from this extension.
- **Exports are text-first.** Markdown and print exports include message text and placeholders for image or attachment references. Binary attachments are not downloaded yet.
- **Rate limits.** Bulk actions use a small concurrency limit, but very large jobs can still trip ChatGPT's throttling.
- **Workspace switching** is not exposed separately; the extension reads the account currently active at chatgpt.com.
- **Year grouping** uses a chat's updated date, or its created date when you sort by creation.
- **Not affiliated with OpenAI.** ChatGPT and OpenAI are trademarks of OpenAI.

## Development

No build step and no dependencies.

```bash
git clone https://github.com/maqfx/chatgpt-chat-manager.git
cd chatgpt-chat-manager
```

Load the folder with **Load unpacked**, edit the files, and press **Reload** on `chrome://extensions` to see changes. The manager tab must be reopened after a reload.

Useful checks:

```bash
node --check background.js
node --check manager.js
node --check print.js
```

Regenerate the PNG icons with:

```bash
node generate-icons.js
```

## Contributing

Issues and pull requests are welcome.

- Keep the extension vanilla HTML/CSS/JS with no build step and no remote code.
- Test the affected flow with **Load unpacked** before opening a PR.
- For bugs, include your Chrome version and any console errors.

## License

[MIT](LICENSE)
