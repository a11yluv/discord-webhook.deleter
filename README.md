# fwhooks

A small Discord webhook utility. Paste one incoming webhook URL, preview the operation, and delete that webhook. No bulk input or server-wide scanning.

The page is plain HTML, CSS and JavaScript. Its visual style is a compact dark interface using GitHub's familiar dark palette: near-black page background, slate panels, thin borders, small controls and restrained blue/green/red states. There are no UI frameworks, icon packs or font CDNs.

## Features

- One webhook URL per operation.
- Preview mode is on by default.
- Live deletion requires a browser confirmation.
- Optional message posted as the Discord bot before deletion.
- The bot message is posted with mentions disabled.
- The Discord bot token is stored only on the Rust API host.
- API requests require a separate service access key.

## Hosting

GitHub Pages serves the static page. The Rust API runs separately as a container service; GitHub Pages cannot run a persistent Rust process.

Published page:

https://a11yluv.github.io/discord-webhook.deleter/

GitHub Pages is configured to deploy from the `main` branch root.

## Rust API

Build the container from the repository root:

```sh
docker build -t fwhooks-api ./backend
docker run --rm -p 8080:8080 --env-file backend/.env fwhooks-api
```

Required environment variable:

- `FWHOOKS_ACCESS_KEY`: a long random value entered in the page's Settings dialog.

Optional:

- `DISCORD_BOT_TOKEN`: required for live deletion when "Post a message first" is enabled.
- `FRONTEND_ORIGINS`: comma-separated allowed browser origins. Default includes `https://a11yluv.github.io`.
- `PORT`: listen port, default 8080.

Never put a Discord bot token or a real `.env` file in this repository.

## Use it

1. Deploy the Rust container to an HTTPS-capable host.
2. Set `FWHOOKS_ACCESS_KEY` on that host.
3. Set `DISCORD_BOT_TOKEN` if bot-authored messages are needed.
4. Open fwhooks and save the API URL and access key under Settings.
5. Paste a single webhook URL.
6. Leave Preview only enabled to verify it. Turn it off to delete, then confirm.

The webhook URL contains its own secret token. Treat it like a password.

## API

All protected routes require `X-FWHOOKS-KEY`.

- `GET /health`
- `POST /api/webhooks/inspect` with `{ "webhook_url": "..." }`
- `POST /api/webhooks/purge` with `webhook_url`, `announce_message`, `dry_run` and `confirmed`

The API accepts one URL string, rejects whitespace and line breaks, only follows direct Discord webhook endpoints, and does not follow redirects.

## Tests

```sh
cd backend
cargo test
```

See [LICENSE](LICENSE).
