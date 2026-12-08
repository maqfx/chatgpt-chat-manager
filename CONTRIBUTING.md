# Contributing

Thanks for helping improve ChatGPT Chat Manager.

## Reporting bugs

Open an issue and include:

- What you expected and what happened.
- Your Chrome version and operating system.
- Any error text from the extension's service worker console (`chrome://extensions` → **service worker**).
- Whether the chat was in a Project, a Custom GPT, archived, or unsorted.

Please do not paste private chat titles or other personal data into an issue. Use invented examples where possible.

## Pull requests

- Keep the extension vanilla HTML/CSS/JS with **no build step and no dependencies**.
- Do not add remote code, CDNs, analytics, or telemetry.
- Keep all network requests limited to `https://chatgpt.com`.
- Test the affected flow by loading the folder with **Load unpacked**.
- Run the static checks before opening a PR:

```bash
node --check background.js
node --check manager.js
```

- Keep changes focused and describe the user-visible behavior in the PR.

## Style

- Match the existing formatting and naming.
- Prefer small helper functions over new abstractions.
- User-facing copy is sentence case, direct, and free of marketing fluff.
- Destructive actions must keep the current confirmation step and visible progress.

## Security

If you find a security issue, please open an issue describing the area without including sensitive reproduction data. Do not test against other people's accounts.
