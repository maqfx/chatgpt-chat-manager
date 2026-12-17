# Privacy Policy

**ChatGPT Chat Manager** is a local-only browser extension. This policy explains what it accesses, where that data goes, and what it stores.

Last updated: December 17, 2026

## Summary

- No account with the developer.
- No developer-operated servers.
- No analytics, ads, tracking, or telemetry.
- The developer does not sell, share, or transmit your data to third parties.
- Everything the extension keeps is stored locally in your browser profile.

## What the extension accesses

To show and manage your history, the extension reads the following from `chatgpt.com` using your existing signed-in session:

- Your ChatGPT session access token, used only to authenticate requests to ChatGPT's own endpoints.
- A stable account key derived from the session response, used only to keep one account's cached history separate from another's.
- Conversation metadata: chat IDs, titles, created and updated timestamps, archived status, and Project/Custom GPT association.
- Project names and IDs.
- Your local settings, such as the deep-scan preference and collapsed date groups.
- Message content, only when you explicitly export a chat: message text, including code blocks and placeholders for image or attachment references, is fetched from ChatGPT to build the Markdown file or print view.

During normal browsing and syncing, the extension does **not** read or store the contents of your messages, attachments, files, or shared links. Message content is read only for an export you request.

## Where data is stored

- Conversation metadata, project names and IDs, and the account key are stored in `chrome.storage.local` on your device.
- The cache is bound to the account that produced it. On startup it is shown only after the current ChatGPT account is confirmed. If the account is different, or cannot be confirmed, the saved cache is discarded and a new sync begins. While the manager remains open, it re-checks the active account when it regains focus, when returning to the tab, and periodically; a different or unverified session clears the displayed metadata and stored cache.
- UI preferences are stored locally in the extension page: sort order and collapsed groups in the manager page's `localStorage`, and the deep-scan preference in `chrome.storage.local`.
- Exported Markdown files are saved wherever your browser saves downloads. The print view exists only in a temporary extension tab and is discarded when you close it. Message content fetched for an export is not written to `chrome.storage.local` or `localStorage`.
- The access token is held in memory only. It is never written to disk by the extension.
- Clear Cache removes the saved metadata at once. Opening or refreshing the manager while signed out also discards it. Uninstalling the extension removes all of its local data. None of this affects your ChatGPT account.

## Network requests

All requests go directly from your browser to `chatgpt.com`, to endpoints ChatGPT's own web app uses. The extension does not contact any other domain.

If Chrome blocks a direct request (usually due to Cloudflare), the extension may briefly open a background `chatgpt.com` tab and make the same request from that page. The tab is closed automatically afterward.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `storage`, `unlimitedStorage` | Cache chat metadata and remember settings. |
| `tabs` | Open the manager tab, open a chat in ChatGPT, open the print view, and manage the optional background tab. |
| `scripting` | Run the fallback request inside a real `chatgpt.com` tab when direct requests are blocked. |
| `host_permissions: https://chatgpt.com/*` | The only site the extension reads from or acts on. |

## Data sharing and sale

None. The developer does not receive, collect, sell, or share your data. There are no third-party analytics or advertising services.

## Security

- The extension is open source, so the network and storage behavior can be audited.
- It does not download or execute remote code.
- Delete actions require a confirmation dialog. Archive and move actions run only after you explicitly select chats and choose the action.
- Exports are fetched only after the signed-in account is verified, and message text is escaped before it is rendered in the print view.

## Changes

Any changes to this policy will be committed to this repository. The current version is always the file at the root of the default branch.

## Contact

Questions or concerns: [open an issue](../../issues) in this repository.
