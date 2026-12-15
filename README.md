# fwhooks

A single-purpose Discord webhook deleter built with React, Vite, and GitHub Primer Product UI.

Paste one incoming webhook URL, confirm, and fwhooks sends the DELETE request directly from your browser to Discord. There is no Rust service, API proxy, bot token, database, or URL storage.

## Features

- One webhook URL per operation.
- Validates the URL before making a request.
- Accepts the stable `discord.com`, legacy `discordapp.com`, and Discord Canary/PTB hosts.
- Accepts unversioned and API v9/v10 webhook routes.
- Recognizes GitHub-compatible `/github` and Slack-compatible `/slack` links, removing those execution-only suffixes before deletion.
- Rejects unlisted/lookalike hosts such as `webhook.discord.com`; it is not a documented Discord API hostname.
- Deletes incoming webhooks only (Discord webhook type 1), which expose a generated token.
- Channel Follower (type 2) and Application (type 3) webhooks do not use this tokenized URL flow and require authenticated management.
- Requires a second confirmation before permanent deletion.
- Sends DELETE to the token-authenticated /api/webhooks/{id}/{token} endpoint on the approved host the user supplied.
- Does not store the webhook URL or send it to a fwhooks server.
- Uses Primer React components and the dark_dimmed Product UI theme.
- Responsive layout with reduced-motion support.

## Requirements

- Node.js 22.12 or newer.
- npm.

## Run locally

    npm install
    npm run dev

Vite prints a local development URL. Open that URL in your browser.

## Test and build

    npm test
    npm run build
    npm run preview

## Deploy to GitHub Pages

The Pages workflow builds the React app and deploys the generated dist/ directory on every push to main.

Published site:

https://a11yluv.github.io/discord-webhook.deleter/

## Privacy and security

The webhook URL contains the token that authorizes use and deletion. Treat it like a password. fwhooks keeps the value in React state in the current browser tab and does not persist or transmit it to any service other than Discord when you confirm deletion.

Discord documents the token-authenticated delete endpoint here:

https://discord.com/developers/docs/resources/webhook#delete-webhook-with-token

A direct browser request still depends on Discord allowing the page's origin through CORS. If the browser blocks the request, a static frontend cannot override that server-side policy. In that case, check whether the webhook was deleted before retrying, because the request may have reached Discord even if the browser could not read the response.

## Disclaimer

fwhooks is an independent community tool and is not affiliated with Discord or GitHub.
