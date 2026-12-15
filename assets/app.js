(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const state = {
    apiUrl: localStorage.getItem("fwhooks.apiUrl") || "",
    apiKey: sessionStorage.getItem("fwhooks.apiKey") || "",
    inspectedUrl: "",
    busy: false
  };

  const els = {
    themeSelect: $("#themeSelect"),
    webhookForm: $("#webhookForm"),
    webhookUrl: $("#webhookUrl"),
    announceToggle: $("#announceToggle"),
    announcement: $("#announcement"),
    messageField: $("#messageField"),
    messageCount: $("#messageCount"),
    dryRunToggle: $("#dryRunToggle"),
    inspectButton: $("#inspectButton"),
    runButton: $("#runButton"),
    resultStatus: $("#resultStatus"),
    resultText: $("#resultText"),
    resultDetails: $("#resultDetails"),
    resultName: $("#resultName"),
    resultId: $("#resultId"),
    resultGuild: $("#resultGuild"),
    resultChannel: $("#resultChannel"),
    statusDot: $("#statusDot"),
    backendStatusTitle: $("#backendStatusTitle"),
    backendStatusCopy: $("#backendStatusCopy"),
    settingsDialog: $("#settingsDialog"),
    apiUrl: $("#apiUrl"),
    apiKey: $("#apiKey"),
    settingsStatus: $("#settingsStatus"),
    toast: $("#toast")
  };

  let toastTimer;

  function setTheme(value) {
    const root = document.documentElement;
    if (value === "dark_dimmed") {
      root.dataset.colorMode = "dark";
      root.dataset.darkTheme = "dark_dimmed";
    } else if (value === "dark") {
      root.dataset.colorMode = "dark";
      root.dataset.darkTheme = "dark";
    } else if (value === "light") {
      root.dataset.colorMode = "light";
      root.dataset.lightTheme = "light";
    } else {
      root.dataset.colorMode = "auto";
      root.dataset.lightTheme = "light";
      root.dataset.darkTheme = "dark";
    }
    localStorage.setItem("fwhooks.theme", value);
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => els.toast.classList.remove("is-visible"), 3200);
  }

  function setServiceState(status, title, copy) {
    els.statusDot.dataset.state = status;
    els.backendStatusTitle.textContent = title;
    els.backendStatusCopy.textContent = copy;
  }

  function updateButtons() {
    const configured = Boolean(state.apiUrl && state.apiKey);
    const hasUrl = Boolean(els.webhookUrl.value.trim());
    els.inspectButton.disabled = state.busy || !configured || !hasUrl;
    els.runButton.disabled = state.busy || !configured || !state.inspectedUrl;
    els.runButton.textContent = els.dryRunToggle.checked ? "Preview removal" : "Remove webhook";
  }

  function updateMessage() {
    els.messageCount.textContent = els.announcement.value.length + " / 1500";
    els.messageField.hidden = !els.announceToggle.checked;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function showResult(item, text) {
    const status = item && item.status ? item.status : "unknown";
    const labels = {
      ready: "Ready",
      would_delete: "Preview",
      deleted: "Deleted",
      unavailable: "Unavailable",
      invalid: "Invalid URL",
      unsupported_type: "Unsupported",
      announcement_failed: "Message failed",
      delete_failed: "Delete failed"
    };
    els.resultStatus.textContent = labels[status] || status;
    els.resultStatus.className = "Label " + (
      status === "deleted" ? "Label--success" :
      status === "ready" || status === "would_delete" ? "Label--accent" :
      status === "unavailable" || status === "invalid" || status === "announcement_failed" || status === "delete_failed" ? "Label--danger" :
      "Label--secondary"
    );
    els.resultText.textContent = text || (item && item.detail) || "The request has finished.";
    const hasDetails = Boolean(item && (item.id || item.name || item.guild_id || item.channel_id));
    els.resultDetails.hidden = !hasDetails;
    if (hasDetails) {
      els.resultName.textContent = item.name || "Unnamed webhook";
      els.resultId.textContent = item.id || "—";
      els.resultGuild.textContent = item.guild_id || "—";
      els.resultChannel.textContent = item.channel_id || "—";
    }
  }

  async function request(path, body) {
    const response = await fetch(state.apiUrl + path, {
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
    if (!response.ok) throw new Error(data.error || data.message || "Service returned HTTP " + response.status + ".");
    return data;
  }

  function setBusy(busy) {
    state.busy = busy;
    els.inspectButton.textContent = busy ? "Working…" : "Inspect webhook";
    updateButtons();
  }

  function currentUrl() {
    return els.webhookUrl.value.trim();
  }

  async function inspectWebhook(event) {
    if (event) event.preventDefault();
    const url = currentUrl();
    if (!url) {
      showToast("Paste one webhook URL first.");
      return;
    }
    setBusy(true);
    els.resultText.textContent = "Checking the webhook with Discord…";
    try {
      const data = await request("/api/webhooks/inspect", { webhook_url: url });
      const item = data.item || {};
      showResult(item, item.detail || (item.status === "ready" ? "This incoming webhook is available to inspect." : "The webhook could not be inspected."));
      if (item.status === "ready") {
        state.inspectedUrl = url;
        setServiceState("online", "Connected", "The Rust service and Discord check responded.");
      } else {
        state.inspectedUrl = "";
      }
    } catch (error) {
      state.inspectedUrl = "";
      showResult({ status: "unavailable" }, error.message || "Could not inspect the webhook.");
      setServiceState("error", "Request failed", "Check the service URL, access key and network connection.");
    } finally {
      setBusy(false);
      updateButtons();
    }
  }

  async function removeWebhook() {
    if (!state.inspectedUrl || state.inspectedUrl !== currentUrl()) {
      state.inspectedUrl = "";
      updateButtons();
      showToast("Inspect the current webhook URL first.");
      return;
    }
    const dryRun = els.dryRunToggle.checked;
    if (!dryRun) {
      const accepted = window.confirm("Delete this incoming webhook? This cannot be undone.");
      if (!accepted) return;
    }

    setBusy(true);
    try {
      const data = await request("/api/webhooks/purge", {
        webhook_url: state.inspectedUrl,
        announce_message: els.announceToggle.checked ? els.announcement.value.trim() : null,
        dry_run: dryRun,
        confirmed: !dryRun
      });
      const item = data.item || {};
      showResult(item, item.detail || (item.status === "deleted" ? "The webhook was deleted." : item.status === "would_delete" ? "Preview complete. No message was sent and nothing was deleted." : "The request has finished."));
      if (item.status === "deleted") {
        state.inspectedUrl = "";
        els.webhookUrl.value = "";
      }
      updateButtons();
    } catch (error) {
      showResult({ status: "delete_failed" }, error.message || "The webhook could not be removed.");
    } finally {
      setBusy(false);
      updateButtons();
    }
  }

  function openSettings() {
    els.apiUrl.value = state.apiUrl;
    els.apiKey.value = state.apiKey;
    els.settingsStatus.textContent = "";
    els.settingsDialog.showModal();
  }

  async function testConnection() {
    const base = els.apiUrl.value.trim().replace(/\/+$/, "");
    const key = els.apiKey.value.trim();
    if (!base || !key) {
      els.settingsStatus.textContent = "Enter the service URL and access key.";
      return;
    }
    els.settingsStatus.textContent = "Checking service…";
    try {
      const health = await fetch(base + "/health", { cache: "no-store", credentials: "omit" });
      if (!health.ok) throw new Error("Service returned HTTP " + health.status + ".");
      const healthData = await health.json();
      if (!healthData.ok) throw new Error("The service did not report healthy.");

      const protectedCheck = await fetch(base + "/api/webhooks/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-FWHOOKS-KEY": key },
        body: JSON.stringify({ webhook_url: "" }),
        cache: "no-store",
        credentials: "omit"
      });
      if (protectedCheck.status === 401 || protectedCheck.status === 503) throw new Error("The access key was rejected or the service is not configured.");
      if (protectedCheck.status !== 400) throw new Error("The protected API check returned HTTP " + protectedCheck.status + ".");
      els.settingsStatus.textContent = "Connection and access key look good.";
      setServiceState("online", "Connected", "The Rust service accepted the access key.");
    } catch (error) {
      els.settingsStatus.textContent = error.message || "Could not connect.";
      setServiceState("error", "Connection failed", "Check the service URL, access key and CORS settings.");
    }
  }

  function saveSettings() {
    state.apiUrl = els.apiUrl.value.trim().replace(/\/+$/, "");
    state.apiKey = els.apiKey.value.trim();
    if (state.apiUrl) localStorage.setItem("fwhooks.apiUrl", state.apiUrl);
    else localStorage.removeItem("fwhooks.apiUrl");
    if (state.apiKey) sessionStorage.setItem("fwhooks.apiKey", state.apiKey);
    else sessionStorage.removeItem("fwhooks.apiKey");
    state.inspectedUrl = "";
    els.settingsDialog.close();
    setServiceState("offline", state.apiUrl && state.apiKey ? "Service configured" : "Not connected", "Test the connection before using the service.");
    updateButtons();
    showToast("Service settings saved in this browser.");
  }

  const storedTheme = localStorage.getItem("fwhooks.theme") || "auto";
  els.themeSelect.value = storedTheme;
  setTheme(storedTheme);
  els.themeSelect.addEventListener("change", () => setTheme(els.themeSelect.value));
  els.webhookForm.addEventListener("submit", inspectWebhook);
  els.webhookUrl.addEventListener("input", () => {
    if (currentUrl() !== state.inspectedUrl) state.inspectedUrl = "";
    updateButtons();
  });
  els.announceToggle.addEventListener("change", updateMessage);
  els.announcement.addEventListener("input", updateMessage);
  els.dryRunToggle.addEventListener("change", updateButtons);
  els.runButton.addEventListener("click", removeWebhook);
  $("#openSettings").addEventListener("click", openSettings);
  $("#closeSettings").addEventListener("click", () => els.settingsDialog.close());
  $("#testConnection").addEventListener("click", testConnection);
  $("#saveSettings").addEventListener("click", saveSettings);

  updateMessage();
  updateButtons();
  if (state.apiUrl && state.apiKey) setServiceState("offline", "Service configured", "Test the connection before using the service.");
})();