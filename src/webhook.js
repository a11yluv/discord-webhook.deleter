const WEBHOOK_PATH = /^\/api\/webhooks\/(\d+)\/([A-Za-z0-9._-]+)\/?$/;

/**
 * Validate a Discord webhook URL and return its canonical endpoint.
 * The token is deliberately kept in memory and is never persisted.
 */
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

  if (parsed.protocol !== "https:" || parsed.hostname !== "discord.com") {
    throw new Error("Use an HTTPS discord.com webhook URL.");
  }

  if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) {
    throw new Error("Remove any credentials, port, query string, or fragment from the URL.");
  }

  const match = parsed.pathname.match(WEBHOOK_PATH);
  if (!match) {
    throw new Error("Use the full /api/webhooks/{id}/{token} URL.");
  }

  const webhookId = match[1];
  const webhookToken = match[2];
  return "https://discord.com/api/webhooks/" + webhookId + "/" + webhookToken;
}

/**
 * Turn Discord HTTP responses into safe, readable messages.
 */
export function getDeleteError(status) {
  if (status === 404) {
    return "Discord could not find this webhook. It may be invalid or already deleted.";
  }

  if (status === 401 || status === 403) {
    return "Discord rejected this webhook URL. Check that the token is correct.";
  }

  if (status === 429) {
    return "Discord rate-limited the request. Wait a moment before trying again.";
  }

  return "Discord responded with HTTP " + status + ".";
}
