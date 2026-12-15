# fwhooks

A small, single-purpose Discord webhook deleter. Paste one incoming webhook URL, confirm, and the browser sends the DELETE request directly to Discord.

## What it does

- Accepts one Discord webhook URL at a time.
- Checks that the URL is a direct Discord webhook endpoint before sending anything.
- Requires a browser confirmation before the irreversible DELETE request.
- Sends `DELETE https://discord.com/api/webhooks/{webhook_id}/{webhook_token}` from the browser.
- Does not store the webhook URL or send it to a fwhooks server.
- Uses React and [Primer Brand](https://primer.style/brand/) components in dark mode.

There is no Rust service, bot token, service URL, access key, database, or proxy.

## Run locally

Serve the repository root over HTTP so the browser can load the ES modules:

```sh
python -m http.server 5500
```

Then open http://localhost:5500.

React, htm, and Primer Brand are loaded as version-pinned ES modules from esm.sh; Primer Brand's stylesheet is loaded from unpkg. No build step is required.

## Deploy to GitHub Pages

The site is static. Keep GitHub Pages configured to deploy the `main` branch from `/(root)`.

Published page:

https://a11yluv.github.io/discord-webhook.deleter/

## Notes

The webhook URL includes the secret token that authorizes deletion. Only paste a URL you are authorized to revoke, and treat it like a password.

The app deliberately does not post a bot-authored announcement. Doing that securely would require a bot token, and a bot token must not be embedded in a public browser app.

A direct browser request depends on Discord allowing the site's origin through CORS. If the browser reports a CORS/network error, the browser has no way to bypass that restriction without a server-side proxy.
