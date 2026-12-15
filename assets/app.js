(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const state = {
    apiUrl: localStorage.getItem("fwhooks.apiUrl") || "",
    apiKey: sessionStorage.getItem("fwhooks.apiKey") || "",
    busy: false
  };

  const el = {
    form: $("#webhookForm"),
    webhook: $("#webhookUrl"),
    preview: $("#dryRunToggle"),
    announce: $("#announceToggle"),
    message: $("#announcement"),
    messageField: $("#messageField"),
    button: $("#submitButton"),
    result: $("#result"),
    resultState: $("#resultState"),
    resultMessage: $("#resultMessage"),
    resultMeta: $("#resultMeta"),
    resultName: $("#resultName"),
    resultId: $("#resultId"),
    resultGuild: $("#resultGuild"),
    resultChannel: $("#resultChannel"),
    serviceDot: $("#serviceDot"),
    serviceText: $("#serviceText"),
    dialog: $("#settingsDialog"),
    apiUrl: $("#apiUrl"),
    apiKey: $("#apiKey"),
    settingsStatus: $("#settingsStatus"),
    toast: $("#toast")
  };

  let toastTimer;

  function currentUrl() {
    return el.webhook.value.trim();
  }

  function configured() {
    return Boolean(state.apiUrl && state.apiKey);
  }

  function setService(status, text) {
    el.serviceDot.dataset.state = status;
    el.serviceText.textContent = text;
  }

  function updateButton() {
    el.button.disabled = state.busy || !configured() || !currentUrl();
    el.button.textContent = state.busy
      ? "Working…"
      : el.preview.checked ? "Preview Webhook" : "Delete Webhook";
    el.button.classList.toggle("is-delete", !el.preview.checked);
  }

  function updateOptions() {
    el.messageField.hidden = !el.announce.checked;
    updateButton();
  }

  function toast(message) {
    el.toast.textContent = message;
    el.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.toast.classList.remove("is-visible"), 3000);
  }

  function showResult(item, fallbackMessage) {
    const labels = {
      ready: "Ready",
      would_delete: "Preview",
      deleted: "Deleted",
      invalid: "Invalid URL",
      unavailable: "Unavailable",
      unsupported_type: "Unsupported",
      announcement_failed: "Message failed",
      delete_failed: "Delete failed"
    };
    const status = item && item.status ? item.status : "unknown";
    el.result.hidden = false;
    el.resultState.textContent = labels[status] || status;
    el.resultState.dataset.state =
      status === "deleted" || status === "would_delete" ? "success" :
      status === "invalid" || status === "unavailable" || status === "announcement_failed" || status === "delete_failed" ? "error" : "";
    el.resultMessage.textContent = fallbackMessage || (item && item.detail) || "Request completed.";

    const hasMeta = Boolean(item && (item.id || item.name || item.guild_id || item.channel_id));
    el.resultMeta.hidden = !hasMeta;
    if (hasMeta) {
      el.resultName.textContent = item.name || "—";
      el.resultId.textContent = item.id || "—";
      el.resultGuild.textContent = item.guild_id || "—";
      el.resultChannel.textContent = item.channel_id || "—";
    }
  }

  async function post(path, body, url = state.apiUrl) {
    const response = await fetch(url + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-FWHOOKS-KEY": state.apiKey
      },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "omit"
    });

    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) {
      throw new Error(data.error || data.message || "The service returned HTTP " + response.status + ".");
    }
    return data;
  }

  async function submitWebhook(event) {
    event.preventDefault();

    const webhookUrl = currentUrl();
    if (!webhookUrl) {
      el.webhook.focus();
      return;
    }

    if (!configured()) {
      toast("Configure the fwhooks service first.");
      openSettings();
      return;
    }

    const preview = el.preview.checked;
    if (!preview) {
      const accepted = window.confirm("Delete this webhook? This cannot be undone.");
      if (!accepted) return;
    }

    state.busy = true;
    updateButton();
    el.result.hidden = false;
    el.resultMessage.textContent = preview ? "Checking the webhook…" : "Sending the message and deleting the webhook…";
    el.resultMeta.hidden = true;

    try {
      const data = await post("/api/webhooks/purge", {
        webhook_url: webhookUrl,
        announce_message: el.announce.checked ? el.message.value.trim() : null,
        dry_run: preview,
        confirmed: !preview
      });
      const item = data.item || {};
      let message = item.detail || "Request completed.";
      if (item.status === "would_delete") message = "Webhook is valid. Preview only — nothing was sent or deleted.";
      if (item.status === "deleted") message = "Webhook deleted.";
      showResult(item, message);

      if (item.status === "deleted") {
        el.webhook.value = "";
        setService("online", "Service connected");
      } else if (item.status === "would_delete") {
        setService("online", "Service connected");
      }
    } catch (error) {
      showResult({ status: "unavailable" }, error.message || "The request failed.");
      setService("error", "Service connection failed");
    } finally {
      state.busy = false;
      updateButton();
    }
  }

  function openSettings() {
    el.apiUrl.value = state.apiUrl;
    el.apiKey.value = state.apiKey;
    el.settingsStatus.textContent = "";
    el.dialog.showModal();
  }

  async function testConnection() {
    const url = el.apiUrl.value.trim().replace(/\/+$/, "");
    const key = el.apiKey.value.trim();
    if (!url || !key) {
      el.settingsStatus.textContent = "Enter an API URL and access key.";
      return;
    }

    el.settingsStatus.textContent = "Testing…";
    try {
      const health = await fetch(url + "/health", { cache: "no-store", credentials: "omit" });
      if (!health.ok) throw new Error("Health check returned HTTP " + health.status + ".");
      const info = await health.json();
      if (!info.ok) throw new Error("The API did not report healthy.");

      const authCheck = await fetch(url + "/api/webhooks/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-FWHOOKS-KEY": key },
        body: JSON.stringify({ webhook_url: "" }),
        cache: "no-store",
        credentials: "omit"
      });
      if (authCheck.status === 401 || authCheck.status === 503) {
        throw new Error("The access key was rejected or is not configured.");
      }
      if (authCheck.status !== 400) throw new Error("API access check returned HTTP " + authCheck.status + ".");

      el.settingsStatus.textContent = "Connection and access key are valid.";
      setService("online", "Service connected");
    } catch (error) {
      el.settingsStatus.textContent = error.message || "Could not connect.";
      setService("error", "Service connection failed");
    }
  }

  function saveSettings() {
    state.apiUrl = el.apiUrl.value.trim().replace(/\/+$/, "");
    state.apiKey = el.apiKey.value.trim();

    if (state.apiUrl) localStorage.setItem("fwhooks.apiUrl", state.apiUrl);
    else localStorage.removeItem("fwhooks.apiUrl");

    if (state.apiKey) sessionStorage.setItem("fwhooks.apiKey", state.apiKey);
    else sessionStorage.removeItem("fwhooks.apiKey");

    el.dialog.close();
    setService(configured() ? "idle" : "", configured() ? "Service configured" : "Service not configured");
    updateButton();
    toast("Settings saved.");
  }

  el.form.addEventListener("submit", submitWebhook);
  el.webhook.addEventListener("input", updateButton);
  el.preview.addEventListener("change", updateButton);
  el.announce.addEventListener("change", updateOptions);
  $("#openSettings").addEventListener("click", openSettings);
  $("#serviceSettings").addEventListener("click", openSettings);
  $("#closeSettings").addEventListener("click", () => el.dialog.close());
  $("#testConnection").addEventListener("click", testConnection);
  $("#saveSettings").addEventListener("click", saveSettings);

  if (configured()) setService("", "Service configured");
  updateOptions();
})();