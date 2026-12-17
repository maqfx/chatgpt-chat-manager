# Changelog

All notable changes to ChatGPT Chat Manager are documented here. This project uses [Semantic Versioning](https://semver.org/).

## [1.2.1] - 2026-12-17

### Fixed

- An open manager now re-verifies the signed-in ChatGPT account on focus, when returning to the tab, and periodically. If the session switches to another account or signs out, displayed chats and cached metadata are cleared without waiting for a manual refresh or close.

### Security

- Watch-mode identity checks reuse an existing `chatgpt.com` tab only and never open a new background tab. Owned fallback tabs are closed after identity checks.

## [1.2.0] - 2026-12-16

### Added

- Per-chat export dialog with **Download Markdown** and **Print / Save as PDF**.
- A clean print view with a built-in Markdown renderer for headings, lists, tables, code blocks, quotes, and links.
- Export fetches messages on demand, verifies the signed-in account first, and never adds message bodies to the local cache.
- New app icon: a deep evergreen mark with a lime chat bubble.

### Changed

- Modernised the dashboard UI: warmer palette, tighter typography, refined sidebar, rows, pills, selection bar, settings switch, dialogs, and responsive layout.
- Updated README and privacy policy to describe on-demand message access for exports.
- No new permissions or runtime dependencies.

## [1.1.0] - 2026-12-08

### Added

- Year filter with counts for the active sidebar filter.
- Collapsible Year → Month date tree for “Recently updated” and “Recently created” sorts.
- Collapse-all / expand-all toolbar toggle, with persisted group state.
- Move chats into ChatGPT Projects from the row menu, bulk bar, or `m` shortcut.
- Drag and drop chats onto a Project, **Unsorted**, or **New project** in the sidebar; multi-selected rows drag together.
- Create a project directly from the move dialog.
- Custom GPT conversion warning when moving a GPT chat into a Project.
- Prominent task panel with live count, percentage, colored progress, and pending-row styling.
- Progress in the browser tab title while an action runs in the background.
- Cancel remaining chats during bulk archive, move, or delete operations.
- Stable project colors based on a hash, with a broader palette.
- Year filter and group state now follow the active filter and sort.

### Changed

- Bulk actions now report progress per chat and finish partial runs cleanly.
- Settings footer and manifest version bumped to 1.1.0.
- README rewritten for public distribution.

### Security

- Cached chat metadata is bound to the signed-in ChatGPT account and is not shown when the account changes or cannot be verified.
- Background actions validate message types, action kinds, chat IDs, project IDs, and API paths before making a request.
- Mutations re-check the current account before running, and the access token remains in memory only.

### Fixed

- Expand-all after collapse-all no longer leaves months collapsed.
- Year counts now exclude archived chats outside the Archived view.
- Dragging chats no longer leaves stale drop highlights.

## [1.0.0] - 2026-12-07

### Added

- Initial release.
- Full history sync from ChatGPT's internal endpoints, including archived chats and Projects.
- Deep project scan for chats hidden from Recents.
- Project and Custom GPT labels with stable colors.
- Instant title search, filters, and sorting.
- Multi-select with shift-click ranges and select-all.
- Bulk archive, unarchive, and soft delete with confirmation.
- Local cache, keyboard shortcuts, dark mode, and full-page manager tab.
