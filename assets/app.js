(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const state = {
    apiUrl: localStorage.getItem("fwhooks.apiUrl") || "",
    apiKey: sessionStorage.getItem("fwhooks.apiKey") || "",
    inspectedLinks: [],
    busy: false
  };
  const els = {
    serviceState: $("#serviceState"), serviceStateText: $("#serviceStateText"),
    backendStatusTitle: $("#backendStatusTitle"), backendStatusCopy: $("#backendStatusCopy"),
    webhookInput: $("#webhookInput"), linkCount: $("#linkCount"), clearLinks: $("#clearLinks"),
    announceToggle: $("#announceToggle"), messageField: $("#messageField"),
    announcement: $("#announcement"), messageCount: $("#messageCount"),
    dryRunToggle: $("#dryRunToggle"), inspectButton: $("#inspectButton"),
    runButton: $("#runButton"), runButtonText: $("#runButtonText"),
    actionHint: $("#actionHint"), resultsSubtitle: $("#resultsSubtitle"),
    resultCount: $("#resultCount"), emptyState: $("#emptyState"),
    resultsList: $("#resultsList"), settingsDialog: $("#settingsDialog"),
    settingsForm: $("#settingsForm"), apiUrl: $("#apiUrl"), apiKey: $("#apiKey"),
    settingsStatus: $("#settingsStatus"), toast: $("#toast")
  };
  let toastTimer = null;

  function cleanBaseUrl(value) { return String(value || "").trim().replace(/\/+$/, ""); }
  function getInputLinks() { return els.webhookInput.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean); }
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => els.toast.classList.remove("is-visible"), 3400);
  }
  function setServiceState(status, title, copy) {
    els.serviceState.dataset.state = status;
    els.serviceStateText.textContent = title;
    els.backendStatusTitle.textContent = title;
    els.backendStatusCopy.textContent = copy;
  }
  function updateCounters() {
    const count = getInputLinks().length;
    els.linkCount.textContent = count + (count === 1 ? " link added" : " links added");
    els.messageCount.textContent = els.announcement.value.length + " / 1500";
  }
  function updateOptions() {
    els.messageField.classList.toggle("is-disabled", !els.announceToggle.checked);
    els.announcement.disabled = !els.announceToggle.checked;
    els.runButtonText.textContent = els.dryRunToggle.checked ? "Preview cleanup" : "Remove selected";
    if (!state.apiUrl || !state.apiKey) els.actionHint.textContent = "Connect your Rust service to start inspecting webhooks.";
    else if (!state.inspectedLinks.length) els.actionHint.textContent = "Inspect your links before starting a cleanup.";
    else if (els.dryRunToggle.checked) els.actionHint.textContent = "Preview mode is on. No message will be sent and nothing will be deleted.";
    else els.actionHint.textContent = "Live removal is enabled. You will be asked to confirm before anything changes.";
    els.runButton.disabled = state.busy || !state.inspectedLinks.length || !state.apiUrl || !state.apiKey;
    els.inspectButton.disabled = state.busy || !state.apiUrl || !state.apiKey || getInputLinks().length === 0;
  }
  function setBusy(busy, action) {
    state.busy = busy;
    els.inspectButton.textContent = busy && action === "inspect" ? "Inspecting…" : "Inspect links";
    els.runButtonText.textContent = busy && action === "purge" ? "Working…" : (els.dryRunToggle.checked ? "Preview cleanup" : "Remove selected");
    updateOptions();
  }
  async function apiRequest(path, body) {
    const response = await fetch(state.apiUrl + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-FWHOOKS-KEY": state.apiKey },
      body: JSON.stringify(body), cache: "no-store", credentials: "omit"
    });
    let data = {};
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) throw new Error(data.error || data.message || "The service returned HTTP " + response.status + ".");
    return data;
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }
  function statusLabel(status) {
    const labels = {
      ready: "Ready", would_delete: "Preview", deleted: "Removed",
      unavailable: "Unavailable", invalid: "Invalid link",
      unsupported_type: "Not supported", announcement_failed: "Notice failed",
      delete_failed: "Removal failed", duplicate: "Duplicate"
    };
    return labels[status] || status || "Unknown";
  }
  function renderResults(items) {
    const results = Array.isArray(items) ? items : [];
    els.resultCount.textContent = results.length + (results.length === 1 ? " item" : " items");
    els.emptyState.hidden = results.length > 0;
    els.resultsList.innerHTML = results.map((item) => {
      const name = item.name || (item.id ? "Webhook " + item.id.slice(-6) : "Webhook link");
      const meta = [item.guild_id ? "Server " + item.guild_id : "", item.channel_id ? "Channel " + item.channel_id : ""].filter(Boolean).join(" · ") || "Details unavailable";
      const detail = item.detail ? '<div class="result-detail">' + escapeHtml(item.detail) + "</div>" : "";
      return '<div class="result-item"><span class="result-avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 7h10M7 12h10M7 17h6"/><path d="M4 3.8h16a1 1 0 0 1 1 1v14.4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4.8a1 1 0 0 1 1-1Z"/></svg></span>' +
        '<span class="result-main"><span class="result-name">' + escapeHtml(name) + '</span><span class="result-meta">' + escapeHtml(meta) + "</span></span>" +
        '<span class="result-status" data-status="' + escapeHtml(item.status) + '">' + escapeHtml(statusLabel(item.status)) + "</span>" + detail + "</div>";
    }).join("");
  }
  function saveConnection() {
    state.apiUrl = cleanBaseUrl(els.apiUrl.value);
    state.apiKey = els.apiKey.value.trim();
    if (state.apiUrl) localStorage.setItem("fwhooks.apiUrl", state.apiUrl);
    else localStorage.removeItem("fwhooks.apiUrl");
    if (state.apiKey) sessionStorage.setItem("fwhooks.apiKey", state.apiKey);
    else sessionStorage.removeItem("fwhooks.apiKey");
    state.inspectedLinks = [];
    renderResults([]);
    els.resultsSubtitle.textContent = "Your inspection results will appear here.";
    updateOptions();
  }
  async function testConnection() {
    const base = cleanBaseUrl(els.apiUrl.value);
    const key = els.apiKey.value.trim();
    if (!base || !key) { els.settingsStatus.textContent = "Enter both the service URL and access key."; return; }
    els.settingsStatus.textContent = "Checking service…";
    try {
      const response = await fetch(base + "/health", { cache: "no-store", credentials: "omit" });
      if (!response.ok) throw new Error("Service returned HTTP " + response.status + ".");
      const data = await response.json();
      if (!data.ok) throw new Error("The service did not report healthy.");
      const protectedResponse = await fetch(base + "/api/webhooks/inspect", {
        method: "POST", headers: { "Content-Type": "application/json", "X-FWHOOKS-KEY": key },
        body: JSON.stringify({ webhook_urls: [] }), cache: "no-store", credentials: "omit"
      });
      if (protectedResponse.status === 401 || protectedResponse.status === 503) throw new Error("The service key was rejected or is not configured.");
      if (protectedResponse.status === 400) {
        els.settingsStatus.textContent = "Connected. The service and access key are working.";
        setServiceState("online", "Service connected", "The API accepted your access key.");
        return;
      }
      if (!protectedResponse.ok) throw new Error("The protected service check failed (HTTP " + protectedResponse.status + ").");
      els.settingsStatus.textContent = "Connected. The service and access key are working.";
      setServiceState("online", "Service connected", "The API accepted your access key.");
    } catch (error) {
      els.settingsStatus.textContent = error.message || "Could not reach the service.";
      setServiceState("error", "Connection failed", error.message || "Check the service URL and key.");
    }
  }
  async function inspectLinks() {
    const links = getInputLinks();
    if (!links.length) { showToast("Add at least one webhook link first."); return; }
    if (links.length > 10) { showToast("Please inspect up to 10 links at a time."); return; }
    setBusy(true, "inspect");
    els.actionHint.textContent = "Checking the links with Discord…";
    try {
      const data = await apiRequest("/api/webhooks/inspect", { webhook_urls: links });
      state.inspectedLinks = links;
      renderResults(data.items || []);
      const ready = (data.items || []).filter((item) => item.status === "ready").length;
      els.resultsSubtitle.textContent = ready + " ready to review out of " + links.length + " submitted.";
      showToast("Inspection finished. Review the results below.");
    } catch (error) {
      state.inspectedLinks = [];
      renderResults([]);
      els.resultsSubtitle.textContent = "Inspection could not be completed.";
      showToast(error.message || "The service could not inspect these links.");
    } finally { setBusy(false); updateOptions(); }
  }
  async function runCleanup() {
    if (!state.inspectedLinks.length) return;
    const dryRun = els.dryRunToggle.checked;
    if (!dryRun) {
      const accepted = window.confirm("Remove the inspected incoming webhooks? This cannot be undone. The bot will post the notice first when that option is enabled.");
      if (!accepted) return;
    }
    setBusy(true, "purge");
    els.actionHint.textContent = dryRun ? "Preparing a read-only preview…" : "Posting the notice and removing selected webhooks…";
    try {
      const data = await apiRequest("/api/webhooks/purge", {
        webhook_urls: state.inspectedLinks,
        announce_message: els.announceToggle.checked ? els.announcement.value.trim() : null,
        dry_run: dryRun, confirmed: !dryRun
      });
      renderResults(data.items || []);
      const completed = (data.items || []).filter((item) => item.status === (dryRun ? "would_delete" : "deleted")).length;
      els.resultsSubtitle.textContent = dryRun ? completed + " item(s) would be removed. No changes were made." : completed + " webhook(s) removed.";
      showToast(dryRun ? "Preview complete. Nothing was changed." : "Cleanup request finished.");
      if (!dryRun && completed > 0) state.inspectedLinks = [];
    } catch (error) { showToast(error.message || "The cleanup could not be completed."); }
    finally { setBusy(false); updateOptions(); }
  }
  function openSettings() {
    els.apiUrl.value = state.apiUrl;
    els.apiKey.value = state.apiKey;
    els.settingsStatus.textContent = "";
    if (typeof els.settingsDialog.showModal === "function") els.settingsDialog.showModal();
    else showToast("Settings dialog is not supported by this browser.");
  }

  $("#openSettings").addEventListener("click", openSettings);
  $("#connectButton").addEventListener("click", openSettings);
  $("#closeSettings").addEventListener("click", () => els.settingsDialog.close());
  $("#testConnection").addEventListener("click", testConnection);
  $("#saveSettings").addEventListener("click", (event) => {
    event.preventDefault();
    saveConnection();
    els.settingsDialog.close();
    const configured = Boolean(state.apiUrl && state.apiKey);
    setServiceState("offline", configured ? "Service configured" : "Service not connected", configured ? "Test the connection before inspecting links." : "Add your service address in settings.");
    showToast(configured ? "Connection settings saved in this browser." : "Connection settings cleared.");
  });
  els.settingsForm.addEventListener("submit", (event) => event.preventDefault());
  els.webhookInput.addEventListener("input", () => {
    updateCounters();
    state.inspectedLinks = [];
    els.resultsSubtitle.textContent = "Inspect the updated list to refresh this review.";
    updateOptions();
  });
  els.announcement.addEventListener("input", updateCounters);
  els.announceToggle.addEventListener("change", updateOptions);
  els.dryRunToggle.addEventListener("change", updateOptions);
  els.clearLinks.addEventListener("click", () => {
    els.webhookInput.value = "";
    state.inspectedLinks = [];
    renderResults([]);
    els.resultsSubtitle.textContent = "Your inspection results will appear here.";
    updateCounters();
    updateOptions();
  });
  els.inspectButton.addEventListener("click", inspectLinks);
  els.runButton.addEventListener("click", runCleanup);

  updateCounters();
  updateOptions();
  if (state.apiUrl && state.apiKey) setServiceState("online", "Service configured", "Connection saved in this browser tab.");
  else setServiceState("offline", "Service not connected", "Add your service address in settings.");
})();