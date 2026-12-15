const ALLOWED_WEBHOOK_HOSTS = new Set([
  "discord.com",
  "discordapp.com",
  "canary.discord.com",
  "ptb.discord.com"
]);

// Discord documents API v9 and v10. Copied webhook URLs normally use the
// unversioned route. GitHub/Slack-compatible execution URLs add a suffix,
// which is not part of the token-authenticated DELETE route.
const WEBHOOK_PATH =
  /^\/api\/(?:(v9|v10)\/)?webhooks\/(\d+)\/([A-Za-z0-9._-]+)(?:\/(github|slack))?\/?$/;

export function normalizeWebhookUrl(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("Paste a Discord webhook URL.");
  }

  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error("That does not look like a valid URL.");
  }

  if (parsed.protocol !== "https:" || !ALLOWED_WEBHOOK_HOSTS.has(parsed.hostname)) {
    throw new Error(
      "Use an HTTPS webhook URL from discord.com, discordapp.com, canary.discord.com, or ptb.discord.com."
    );
  }

  if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) {
    throw new Error("Remove any credentials, port, query string, or fragment from the URL.");
  }

  const match = parsed.pathname.match(WEBHOOK_PATH);
  if (!match) {
    throw new Error(
      "Use the full /api/webhooks/{id}/{token} URL, optionally with /v9, /v10, /github, or /slack."
    );
  }

  const apiVersion = match[1] ?? "";
  const webhookId = match[2];
  const webhookToken = match[3];

  // /github and /slack are execution-only endpoints. Delete Webhook with
  // Token uses the base /webhooks/{id}/{token} path.
  return (
    parsed.origin +
    "/api/" +
    (apiVersion ? apiVersion + "/" : "") +
    "webhooks/" +
    webhookId +
    "/" +
    webhookToken
  );
}

export function getDeleteError(status) {
  if (status === 404) {
    return "Discord could not find this webhook. It may be invalid or already deleted.";
  }

  if (status === 401 || status === 403) {
    return "Discord rejected this webhook URL. Check that the token is correct.";
  }

  if (status === 429) {
    return "Discord rate-limited this request. Wait a moment before trying again.";
  }

  return "Discord responded with HTTP " + status + ".";
}
