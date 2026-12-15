import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import htm from "htm";
import { ThemeProvider, Button, TextInput } from "@primer/react-brand";

const html = htm.bind(React.createElement);
const REPOSITORY_URL = "https://github.com/a11yluv/discord-webhook.deleter";

function normalizeWebhookUrl(value) {
  let parsed;

  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error("Enter a valid Discord webhook URL.");
  }

  const validHost = parsed.hostname === "discord.com";
  const validProtocol = parsed.protocol === "https:";
  const noCredentials = !parsed.username && !parsed.password;
  const noExtras = !parsed.port && !parsed.search && !parsed.hash;
  const validPath = /^\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+\/?$/.test(parsed.pathname);

  if (!validHost || !validProtocol || !noCredentials || !noExtras || !validPath) {
    throw new Error("Use one full https://discord.com/api/webhooks/{id}/{token} URL.");
  }

  parsed.pathname = parsed.pathname.replace(/\/$/, "");
  return parsed.toString();
}

async function getDiscordError(response) {
  let detail = "";

  try {
    const body = await response.text();
    if (body) {
      try {
        const data = JSON.parse(body);
        detail = typeof data.message === "string" ? data.message : "";
      } catch {
        detail = body.slice(0, 180);
      }
    }
  } catch {
    // The status code is still enough to explain the failure.
  }

  if (response.status === 404) {
    return "Discord returned 404. The webhook URL is invalid or it has already been deleted.";
  }
  if (response.status === 401 || response.status === 403) {
    return "Discord rejected this webhook URL.";
  }
  if (response.status === 429) {
    return "Discord rate-limited this request. Try again later.";
  }

  return detail
    ? `Discord returned HTTP ${response.status}: ${detail}`
    : `Discord returned HTTP ${response.status}.`;
}

function App() {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();

    let webhookUrl;
    try {
      webhookUrl = normalizeWebhookUrl(url);
    } catch (error) {
      setStatus({ tone: "error", message: error.message });
      return;
    }

    const confirmed = window.confirm(
      "Delete this Discord webhook permanently? This cannot be undone."
    );
    if (!confirmed) return;

    setBusy(true);
    setStatus({ tone: "info", message: "Sending DELETE request to Discord…" });

    try {
      const response = await fetch(webhookUrl, {
        method: "DELETE",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        redirect: "error"
      });

      if (!response.ok) {
        throw new Error(await getDiscordError(response));
      }

      setUrl("");
      setStatus({ tone: "success", message: "Webhook deleted successfully." });
    } catch (error) {
      const message = error instanceof TypeError
        ? "The browser could not read a response from Discord. Check your connection; a browser CORS restriction can also block direct requests."
        : error.message || "The request failed.";

      setStatus({ tone: "error", message });
    } finally {
      setBusy(false);
    }
  }

  return html`
    <${ThemeProvider} colorMode="dark">
      <div className="app-shell">
        <header className="topbar">
          <div className="topbar-inner">
            <a className="brand" href="./" aria-label="fwhooks home">fwhooks</a>
            <a className="source-link" href=${REPOSITORY_URL} target="_blank" rel="noreferrer">GitHub</a>
          </div>
        </header>

        <main className="main">
          <div className="page-heading">
            <h1>Webhook Deleter 3000</h1>
            <p>Delete a Discord webhook.</p>
          </div>

          <form className="delete-form" onSubmit=${handleSubmit}>
            <label className="field-label" htmlFor="webhook-url">Webhook</label>
            <${TextInput}
              id="webhook-url"
              name="webhook-url"
              type="url"
              value=${url}
              onChange=${(event) => setUrl(event.currentTarget.value)}
              placeholder="https://discord.com/api/webhooks/..."
              autoComplete="off"
              autoCapitalize="off"
              spellCheck=${false}
              fullWidth=${true}
              required=${true}
              aria-describedby="privacy-note"
              className="webhook-input"
            />
            <${Button}
              type="submit"
              variant="primary"
              size="medium"
              block=${true}
              disabled=${busy || !url.trim()}
              className="delete-button"
            >
              ${busy ? "Deleting…" : "Delete Webhook"}
            </${Button}>
          </form>

          ${status ? html`
            <p className=${`status-message status-${status.tone}`} role="status" aria-live="polite">
              ${status.message}
            </p>
          ` : null}

          <p className="privacy-note" id="privacy-note">
            Runs in your browser. The webhook URL is sent directly to Discord, not to a fwhooks server.
          </p>
        </main>

        <footer className="footer">
          <span>fwhooks</span>
          <a href=${REPOSITORY_URL} target="_blank" rel="noreferrer">Source</a>
        </footer>
      </div>
    </${ThemeProvider}>
  `;
}

createRoot(document.getElementById("root")).render(React.createElement(App));
