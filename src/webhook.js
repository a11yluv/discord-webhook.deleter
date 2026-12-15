const ALLOWED_WEBHOOK_HOSTS = new Set([
  "discord.com",
  "discordapp.com",
  "canary.discord.com",
  "ptb.discord.com"
]);

// Discord currently documents API v9 and v10. Versioned paths are optional
// because URLs copied from the Discord client use /api/webhooks/...
const WEBHOOK_PATH = /^\/api\/(?:v(9|10)\/)?webhooks\/(\d+)\/([A-Za-z0-9._-]+)\/?$/;

/**
 * Validate an incoming Discord webhook URL and return the same approved
 * endpoint without a trailing slash. Do not rewrite the hostname: legacy and
 * test-build URLs should be sent to the host the user actually pasted.
 *
 * The token stays in React memory and is never persisted.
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

  if (parsed.protocol !== "https:" || !ALLOWED_WEBHOOK_HOSTS.has(parsed.hostname)) {
    throw new Error(
      "Use an HTTPS webhook URL from discord.com, discordapp.com, canary.discord.com, or ptb.discord.com."
    );
  }

  if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) {
    throw new Error("Remove any credentials, port, query string, or fragment from the URL.");
  }

  if (!WEBHOOK_PATH.test(parsed.pathname)) {
    throw new Error("Use the full /api/webhooks/{id}/{token} URL, optionally with /v9 or /v10.");
  }

  // Preserve the approved host and versioned path exactly. Remove only a
  // trailing slash so the DELETE request targets the correct route.
  const path = parsed.pathname.replace(/\/+$/, "");
  return parsed.origin + path;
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
    return "Discord rate-limited this request. Wait a moment before trying again.";
  }

  return "Discord responded with HTTP " + status + ".";
}
