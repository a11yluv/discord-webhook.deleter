import test from "node:test";
import assert from "node:assert/strict";
import { getDeleteError, normalizeWebhookUrl } from "../src/webhook.js";

const VALID_URL = "https://discord.com/api/webhooks/123456789012345678/abc_DEF-123.token";

test("accepts the standard Discord webhook URL", () => {
  assert.equal(normalizeWebhookUrl(VALID_URL), VALID_URL);
});

test("accepts legacy discordapp.com webhook URLs", () => {
  const url = VALID_URL.replace("discord.com", "discordapp.com");
  assert.equal(normalizeWebhookUrl(url), url);
});

test("accepts Discord Canary and PTB webhook URLs", () => {
  for (const host of ["canary.discord.com", "ptb.discord.com"]) {
    const url = VALID_URL.replace("discord.com", host);
    assert.equal(normalizeWebhookUrl(url), url);
  }
});

test("accepts versioned v9 and v10 API webhook routes", () => {
  for (const version of ["v9", "v10"]) {
    const url = VALID_URL.replace("/api/webhooks/", "/api/" + version + "/webhooks/");
    assert.equal(normalizeWebhookUrl(url), url);
  }
});

test("normalizes GitHub-compatible webhook URLs to the token DELETE route", () => {
  const githubUrl = VALID_URL + "/github";
  assert.equal(normalizeWebhookUrl(githubUrl), VALID_URL);
  assert.equal(normalizeWebhookUrl(githubUrl + "/"), VALID_URL);
});

test("normalizes Slack-compatible webhook URLs to the token DELETE route", () => {
  const slackUrl = VALID_URL + "/slack";
  assert.equal(normalizeWebhookUrl(slackUrl), VALID_URL);
});

test("normalizes versioned GitHub and Slack routes without changing the host", () => {
  for (const version of ["v9", "v10"]) {
    for (const suffix of ["github", "slack"]) {
      const url = VALID_URL
        .replace("/api/webhooks/", "/api/" + version + "/webhooks/") + "/" + suffix;
      const expected = VALID_URL.replace("/api/webhooks/", "/api/" + version + "/webhooks/");
      assert.equal(normalizeWebhookUrl(url), expected);
    }
  }
});

test("removes a trailing slash but preserves the approved host", () => {
  assert.equal(normalizeWebhookUrl(VALID_URL + "/"), VALID_URL);
  const legacyUrl = VALID_URL.replace("discord.com", "discordapp.com");
  assert.equal(normalizeWebhookUrl(legacyUrl + "/"), legacyUrl);
});

test("rejects webhook.discord.com because it is not an approved API host", () => {
  const url = VALID_URL.replace("discord.com", "webhook.discord.com");
  assert.throws(() => normalizeWebhookUrl(url), /discord.com/);
});

test("rejects lookalike and unlisted subdomains", () => {
  for (const host of [
    "evil-discord.com",
    "discord.com.evil.example",
    "hooks.discord.com",
    "foo.canary.discord.com"
  ]) {
    const url = VALID_URL.replace("discord.com", host);
    assert.throws(() => normalizeWebhookUrl(url), /discord.com/);
  }
});

test("rejects non-Discord hosts", () => {
  assert.throws(
    () => normalizeWebhookUrl(VALID_URL.replace("discord.com", "example.com")),
    /discord.com/
  );
});

test("rejects insecure HTTP", () => {
  assert.throws(() => normalizeWebhookUrl(VALID_URL.replace("https:", "http:")), /HTTPS/);
});

test("rejects query strings and fragments", () => {
  assert.throws(() => normalizeWebhookUrl(VALID_URL + "?anything=1"), /query string/);
  assert.throws(() => normalizeWebhookUrl(VALID_URL + "#token"), /query string/);
});

test("rejects extra path segments and unsupported API versions", () => {
  assert.throws(() => normalizeWebhookUrl(VALID_URL + "/messages"), /full/);
  assert.throws(
    () => normalizeWebhookUrl(VALID_URL.replace("/api/webhooks/", "/api/v8/webhooks/")),
    /full/
  );
  assert.throws(() => normalizeWebhookUrl(VALID_URL + "/unknown"), /full/);
});

test("rejects empty and non-webhook Discord URLs", () => {
  assert.throws(() => normalizeWebhookUrl("  "), /Paste/);
  assert.throws(() => normalizeWebhookUrl("https://discord.com/channels/123/456"), /full/);
});

test("returns useful messages for common Discord errors", () => {
  assert.match(getDeleteError(404), /already deleted/);
  assert.match(getDeleteError(429), /rate-limited/);
  assert.match(getDeleteError(500), /HTTP 500/);
});
