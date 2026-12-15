import test from "node:test";
import assert from "node:assert/strict";
import { getDeleteError, normalizeWebhookUrl } from "../src/webhook.js";

const VALID_URL = "https://discord.com/api/webhooks/123456789012345678/abc_DEF-123.token";

test("normalizes a valid Discord webhook URL", () => {
  assert.equal(normalizeWebhookUrl(VALID_URL), VALID_URL);
});

test("accepts a trailing slash and removes it", () => {
  assert.equal(normalizeWebhookUrl(VALID_URL + "/"), VALID_URL);
});

test("rejects a non-Discord host", () => {
  assert.throws(() => normalizeWebhookUrl(VALID_URL.replace("discord.com", "example.com")), /discord.com/);
});

test("rejects insecure HTTP", () => {
  assert.throws(() => normalizeWebhookUrl(VALID_URL.replace("https:", "http:")), /HTTPS/);
});

test("rejects query strings and fragments", () => {
  assert.throws(() => normalizeWebhookUrl(VALID_URL + "?anything=1"), /query string/);
  assert.throws(() => normalizeWebhookUrl(VALID_URL + "#token"), /query string/);
});

test("rejects extra path segments", () => {
  assert.throws(() => normalizeWebhookUrl(VALID_URL + "/messages"), /full/);
});

test("rejects empty input", () => {
  assert.throws(() => normalizeWebhookUrl("  "), /Paste/);
});

test("rejects non-webhook Discord URLs", () => {
  assert.throws(() => normalizeWebhookUrl("https://discord.com/channels/123/456"), /full/);
});

test("returns useful messages for common Discord errors", () => {
  assert.match(getDeleteError(404), /already deleted/);
  assert.match(getDeleteError(429), /rate-limited/);
  assert.match(getDeleteError(500), /HTTP 500/);
});
