# fwhooks

fwhooks inspects and removes one Discord incoming webhook at a time.

Paste a single webhook URL, inspect its details, and choose whether to preview or remove it. When enabled, the bot posts a message in the webhook's channel before the webhook is deleted.

The interface uses GitHub Primer CSS and Primer design tokens. It supports light, dark, dark-dimmed and system appearance modes.

## What it does

- Inspects one Discord incoming webhook URL.
- Previews the deletion without changing anything.
- Deletes one incoming webhook after a separate confirmation.
- Optionally posts a configurable message as your Discord bot before deletion.
- Keeps the Discord bot token in the Rust service environment, not in the website.
- Accepts one webhook URL per request. The API contract is a single `webhook_url` string; it does not accept a collection of links.

It does not crawl servers, scan every channel, or select multiple webhooks.

## Project layout

- `index.html`: the page structure and Primer-based controls.
- `assets/styles.css`: responsive layout adjustments using Primer tokens.
- `assets/app.js`: one-webhook-at-a-time interaction and theme selection.
- `backend/`: Rust HTTP API that talks to Discord.
- `.github/workflows/pages.yml`: GitHub Pages deployment.
- `.github/workflows/rust.yml`: Rust compile and test checks.

## Interface and Primer

The page loads the official `@primer/css` stylesheet and `@primer/primitives` token stylesheets from jsDelivr. It uses Primer's component classes, including Header, UnderlineNav, Box, form controls, buttons, labels and its functional color tokens.

Appearance choices are System, Light, Dark and Dark dimmed. The selected appearance is saved in the browser.

## Hosting

GitHub Pages serves the static frontend. It cannot run a persistent Rust process or protect a Discord bot token. The Rust API must be deployed separately to an HTTPS-capable container host.

The interface connects to that API using the service URL and `FWHOOKS_ACCESS_KEY`. The service URL is saved in local storage; the access key is held in session storage for the current tab.

## Publish the website

1. Open this repository's Settings.
2. Open Pages.
3. Set **Source** to **Deploy from a branch**.
4. Select `main` and the `/(root)` folder.
5. Save the setting.

GitHub's built-in Pages deployment publishes the root of `main` when new commits are pushed. The Rust API is not part of that deployment.

Expected URL:

https://a11yluv.github.io/discord-webhook.deleter/

## Run the Rust API

The optional announcement feature uses a Discord bot. Add the bot to the server and give it permission to view the webhook's channel and send messages. Its token must be stored as a secret in the API host.

The webhook URL itself includes the token that authorises inspection and deletion of that individual webhook. Do not share it or commit it.

### Environment variables

Required:

- `FWHOOKS_ACCESS_KEY`: a long random secret used to protect the API.

Optional:

- `DISCORD_BOT_TOKEN`: required for live deletion when the announcement option is enabled.
- `FRONTEND_ORIGINS`: comma-separated browser origins allowed to call the API. The default includes the GitHub Pages origin and local development origins.
- `PORT`: service port; container hosts commonly supply this.

Copy `backend/.env.example` for local development. Do not commit a real `.env` file.

### Docker

From the repository root:

```sh
docker build -t fwhooks-api ./backend
docker run --rm -p 8080:8080 --env-file backend/.env fwhooks-api
```

The health endpoint is `GET /health`.

## Connect the website

1. Open fwhooks.
2. Open **Service settings**.
3. Enter the HTTPS URL of the Rust API.
4. Enter the `FWHOOKS_ACCESS_KEY`.
5. Test the connection and save.
6. Paste one webhook URL and select **Inspect webhook**.

## API

All protected requests require the `X-FWHOOKS-KEY` header.

### Inspect one webhook

`POST /api/webhooks/inspect`

```json
{
  "webhook_url": "https://discord.com/api/webhooks/WEBHOOK_ID/WEBHOOK_TOKEN"
}
```

The API returns a single `item` object.

### Preview or delete one webhook

`POST /api/webhooks/purge`

```json
{
  "webhook_url": "https://discord.com/api/webhooks/WEBHOOK_ID/WEBHOOK_TOKEN",
  "announce_message": "Webhook removal notice",
  "dry_run": true,
  "confirmed": false
}
```

Preview mode is enabled in the browser by default. For live deletion, the browser asks for confirmation and sends `dry_run: false` and `confirmed: true`.

If an announcement message is supplied for a live deletion, the API posts it as the bot first. If the bot cannot post the message, the webhook is left untouched. Mentions are disabled in the message request.

The API rejects malformed URLs, non-Discord hosts, non-HTTPS URLs, non-incoming webhook types and multi-line input. It limits request bodies and does not follow redirects when contacting Discord.

## Development

Serve the repository root using any static file server. The Rust API can be run from `backend/` with `cargo run` after setting its environment variables.

Run backend tests with:

```sh
cd backend
cargo test
```

## License

See [LICENSE](LICENSE).
