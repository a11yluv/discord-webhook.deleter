import test from "node:test";
import assert from "node:assert/strict";
import { getDeleteError, normalizeWebhookUrl } from "../src/webhook.js";

const webhook = "https://discord.com/api/webhooks/123456789012345678/abc_DEF-123.token";

test("accepts the standard webhook URL", () => {
  assert.equal(normalizeWebhookUrl(webhook), webhook);
});

test("accepts Discord's alternate hosts", () => {
  for (const host of ["discordapp.com", "canary.discord.com", "ptb.discord.com"]) {
    const url = webhook.replace("discord.com", host);
    assert.equal(normalizeWebhookUrl(url), url);
  }
});

test("accepts API v9 and v10 routes", () => {
  for (const version of ["v9", "v10"]) {
    const url = webhook.replace("/api/webhooks/", "/api/" + version + "/webhooks/");
    assert.equal(normalizeWebhookUrl(url), url);
  }
});

test("removes GitHub and Slack route suffixes for deletion", () => {
  for (const suffix of ["github", "slack"]) {
    assert.equal(normalizeWebhookUrl(webhook + "/" + suffix), webhook);
    assert.equal(normalizeWebhookUrl(webhook + "/" + suffix + "/"), webhook);
  }
});

test("preserves the host and API version when normalizing integration URLs", () => {
  for (const host of ["discordapp.com", "canary.discord.com", "ptb.discord.com"]) {
    for (const version of ["v9", "v10"]) {
      const url = webhook
        .replace("discord.com", host)
        .replace("/api/webhooks/", "/api/" + version + "/webhooks/") + "/github";
      const expected = url.replace("/github", "");
      assert.equal(normalizeWebhookUrl(url), expected);
    }
  }
});

test("removes a trailing slash", () => {
  assert.equal(normalizeWebhookUrl(webhook + "/"), webhook);
});

test("rejects lookalike and unlisted hosts", () => {
  for (const host of [
    "webhook.discord.com",
    "evil-discord.com",
    "discord.com.evil.example",
    "hooks.discord.com",
    "foo.canary.discord.com",
    "example.com"
  ]) {
    assert.throws(() => normalizeWebhookUrl(webhook.replace("discord.com", host)));
  }
});

test("rejects HTTP and URLs with extra parts", () => {
  assert.throws(() => normalizeWebhookUrl(webhook.replace("https:", "http:")));
  assert.throws(() => normalizeWebhookUrl(webhook + "?foo=bar"));
  assert.throws(() => normalizeWebhookUrl(webhook + "#token"));
  assert.throws(() => normalizeWebhookUrl(webhook.replace("https://", "https://user@")));
  assert.throws(() => normalizeWebhookUrl(webhook + ":443"));
});

test("rejects invalid webhook paths", () => {
  assert.throws(() => normalizeWebhookUrl("https://discord.com/channels/123/456"));
  assert.throws(() => normalizeWebhookUrl(webhook + "/messages"));
  assert.throws(() => normalizeWebhookUrl(webhook.replace("/api/webhooks/", "/api/v8/webhooks/")));
  assert.throws(() => normalizeWebhookUrl(webhook + "/unknown"));
});

test("rejects empty input", () => {
  assert.throws(() => normalizeWebhookUrl(""));
  assert.throws(() => normalizeWebhookUrl("   "));
});

test("returns useful messages for Discord errors", () => {
  assert.match(getDeleteError(404), /already have been deleted/);
  assert.match(getDeleteError(401), /rejected/);
  assert.match(getDeleteError(429), /rate-limiting/);
  assert.match(getDeleteError(500), /HTTP 500/);
});
