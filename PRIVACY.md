# Privacy Policy

**ChatGPT Chat Manager** is a local-only browser extension. This policy explains what it accesses, where that data goes, and what it stores.

Last updated: December 8, 2026

## Summary

- No account with the developer.
- No developer-operated servers.
- No analytics, ads, tracking, or telemetry.
- No chat data is sold, shared, or transmitted to third parties.
- Everything the extension keeps is stored locally in your browser profile.

## What the extension accesses

To show and manage your history, the extension reads the following from `chatgpt.com` using your existing signed-in session:

- Your ChatGPT session access token, used only to authenticate requests to ChatGPT's own endpoints.
- Conversation metadata: chat IDs, titles, created and updated timestamps, archived status, and Project/Custom GPT association.
- Project names and IDs.
- Your local settings, such as the deep-scan preference and collapsed date groups.

The extension does **not** read or store the contents of your messages, attachments, files, or shared links.

## Where data is stored

- The chat and project cache is stored in `chrome.storage.local` on your device.
- UI preferences (sort order and collapsed groups) are stored in the extension's local storage.
- The access token is held in memory only. It is never written to disk by the extension.
- Clearing the extension's cache or uninstalling it removes the local data. This does not affect your ChatGPT account.

## Network requests

All requests go directly from your browser to `chatgpt.com`, to endpoints ChatGPT's own web app uses. The extension does not contact any other domain.

If Chrome blocks a direct request (usually due to Cloudflare), the extension may briefly open a background `chatgpt.com` tab and make the same request from that page. The tab is closed automatically afterward.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `storage`, `unlimitedStorage` | Cache chat metadata and remember settings. |
| `tabs` | Open the manager tab, open a chat in ChatGPT, and manage the optional background tab. |
| `scripting` | Run the fallback request inside a real `chatgpt.com` tab when direct requests are blocked. |
| `host_permissions: https://chatgpt.com/*` | The only site the extension reads from or acts on. |

## Data sharing and sale

None. The developer does not receive, collect, sell, or share your data. There are no third-party analytics or advertising services.

## Security

- The extension is open source, so the network and storage behavior can be audited.
- It does not download or execute remote code.
- Delete and move actions only run after you explicitly select chats and confirm the action.

## Changes

Any changes to this policy will be committed to this repository. The current version is always the file at the root of the default branch.

## Contact

Questions or concerns: [open an issue](../../issues) in this repository.
