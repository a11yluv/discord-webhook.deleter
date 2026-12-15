const hosts = new Set([
  "discord.com",
  "discordapp.com",
  "canary.discord.com",
  "ptb.discord.com"
]);

const webhookPath =
  /^\/api\/(?:(v9|v10)\/)?webhooks\/(\d+)\/([A-Za-z0-9._-]+)(?:\/(github|slack))?\/?$/;

export function normalizeWebhookUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Paste a Discord webhook URL.");
  }

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Enter a valid URL.");
  }

  if (url.protocol !== "https:" || !hosts.has(url.hostname)) {
    throw new Error(
      "Use an HTTPS URL from discord.com, discordapp.com, canary.discord.com, or ptb.discord.com."
    );
  }

  if (url.username || url.password || url.port || url.search || url.hash) {
    throw new Error("Remove any credentials, port, query string, or fragment.");
  }

  const match = url.pathname.match(webhookPath);
  if (!match) {
    throw new Error("Use a full webhook URL with its ID and token.");
  }

  const [, version, id, token] = match;
  return url.origin + "/api/" + (version ? version + "/" : "") + "webhooks/" + id + "/" + token;
}

export function getDeleteError(status) {
  if (status === 404) {
    return "Webhook not found. It may already have been deleted.";
  }

  if (status === 401 || status === 403) {
    return "Discord rejected the webhook URL. Check that it is correct.";
  }

  if (status === 429) {
    return "Discord is rate-limiting requests. Try again in a moment.";
  }

  return "Discord returned HTTP " + status + ".";
}
