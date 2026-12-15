# fwhooks

A small, responsive workspace for reviewing and removing Discord incoming webhooks.

The first release works with webhook URLs that an authorised user explicitly provides. It does not scan every webhook in a server.

## What is included

- A mobile-first static interface for GitHub Pages.
- Link inspection against Discord's webhook endpoint.
- Preview-only mode, enabled by default.
- An explicit confirmation before live removal.
- An optional notice posted once per channel by your Discord bot before removal.
- A Rust API service that keeps the bot token off the public website.
- An API access key, strict webhook URL validation, batch limits, and mention suppression.

Only incoming webhooks (Discord webhook type 1) are supported. Application and channel-follower webhooks are left untouched.

## Hosting model

GitHub Pages serves only the static interface. It cannot run the Rust API or safely store a Discord bot token. The API in backend/ must run as a separate HTTPS service, for example on a container host.

The interface never asks for your Discord bot token. The browser stores the API URL in local storage and the fwhooks access key in session storage for the current tab. Webhook URLs are sent to the configured API only when you choose Inspect or Preview/Remove.

## Publish the website

1. Open this repository's Settings.
2. Open Pages under "Code and automation".
3. Under "Build and deployment", set Source to "GitHub Actions".
4. Save the setting.

The workflow in .github/workflows/pages.yml deploys the site after pushes to main. GitHub's Pages setting must be switched to GitHub Actions once before the workflow can publish.

The expected project site URL is:

https://a11yluv.github.io/discord-webhook.deleter/

## Run the Rust API

You need a Discord bot application for the optional bot-authored notice. Add the bot to the server(s) where it will post notices, and grant only the permissions it needs to view the target channel and send messages. The bot token belongs in the API host's secret/environment settings.

The actual webhook removal uses the exact token URL you supplied. Possession of that URL grants control over that individual incoming webhook. Keep webhook links private.

### Required service setting

Set a long, random FWHOOKS_ACCESS_KEY in the API host. This protects the API from unauthorised use. Do not run the service publicly without it.

### Optional service settings

- DISCORD_BOT_TOKEN: required when "Post a note before removal" is enabled for a live cleanup.
- FRONTEND_ORIGINS: comma-separated allowed browser origins. The default includes the GitHub Pages origin and two local development origins.
- PORT: listening port. Most container hosts provide this automatically.

Copy backend/.env.example as a local reference, then provide real values through your host's secret manager. Do not commit a real .env file.

### Build with Docker

From the backend/ directory:

docker build -t fwhooks-api .

Run locally:

docker run --rm -p 8080:8080 --env-file .env fwhooks-api

The health endpoint is GET /health.

## Connect the page

1. Open the fwhooks site.
2. Select the settings button in the top-right corner.
3. Enter the Rust API's HTTPS URL.
4. Enter the FWHOOKS_ACCESS_KEY value.
5. Test the connection, then save.
6. Paste up to 10 incoming webhook URLs, one per line, and select Inspect links.

The access key is held in the current browser tab's session storage. Close the tab to clear it. The API URL is stored in local storage.

## Cleanup behaviour

- Preview mode is on by default. It fetches each webhook's details and reports what would be removed without sending a notice or deleting anything.
- Live removal requires a browser confirmation and an API request with confirmed=true.
- If the bot notice is enabled, the Rust API posts the configured text as the bot, with mentions disabled. The webhook is left untouched if that notice cannot be posted.
- The notice is sent once per channel in a batch.
- Duplicate webhook IDs are processed only once.
- The API accepts a maximum of 10 links per request.
- The tool reports individual failures rather than hiding them.

## API endpoints

- GET /health
- POST /api/webhooks/inspect
- POST /api/webhooks/purge

Protected requests must include the X-FWHOOKS-KEY header. Request and response formats are used by assets/app.js.

## Security notes

A Discord webhook URL contains a secret token. Treat it like a password. Use HTTPS for the Rust API, keep the API access key private, and never put the Discord bot token in GitHub Pages files, JavaScript, or a public repository.

The first release deliberately avoids server-wide discovery and unattended bulk cleanup. It only acts on the exact incoming webhook URLs provided by the operator, and only after an inspection and a separate live-removal confirmation.

## Development

The website is plain HTML, CSS, and JavaScript. Serve the repository root with any static file server.

The API is Rust (Axum + reqwest). From backend/ run cargo run after setting the environment variables described above.

## License

See LICENSE.
