# fwhooks

A small web app for deleting Discord incoming webhooks.

Paste a webhook URL, confirm, and fwhooks sends a DELETE request straight to Discord. The URL is kept in the tab and isn't sent to another service.

## Run locally

Requires Node.js 22.12 or newer.

\`\`\`sh
npm install
npm run dev
\`\`\`

## Test and build

\`\`\`sh
npm test
npm run build
\`\`\`

## Supported URLs

The form accepts webhook URLs on:

- \`discord.com\`
- \`discordapp.com\`
- \`canary.discord.com\`
- \`ptb.discord.com\`

Unversioned, API v9 and API v10 paths are accepted. GitHub and Slack webhook URLs ending in \`/github\` or \`/slack\` are also accepted; those suffixes are removed before deletion.

Only incoming webhooks can be deleted with a token URL. Channel follower and application webhooks need a different authenticated request.

## GitHub Pages

The site is deployed from the \`main\` branch by GitHub Actions:

https://a11yluv.github.io/discord-webhook.deleter/

Discord must allow the browser request through CORS. If it doesn't, a static site can't work around that restriction. Check whether the webhook was deleted before retrying a request that failed with a network error.

## License

Unlicense. See [LICENSE](LICENSE).
