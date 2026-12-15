import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BaseStyles,
  Button,
  FormControl,
  ThemeProvider,
  TextInput
} from "@primer/react";
import "@primer/primitives/dist/css/functional/themes/dark-dimmed.css";
import "@fontsource-variable/mona-sans/wght.css";
import "./app.css";
import { getDeleteError, normalizeWebhookUrl } from "./webhook.js";

const REPOSITORY_URL = "https://github.com/a11yluv/discord-webhook.deleter";

function App() {
  const [webhookUrl, setWebhookUrl] = useState("");
  const [validatedUrl, setValidatedUrl] = useState("");
  const [inputError, setInputError] = useState("");
  const [status, setStatus] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const inputRef = useRef(null);

  function handleInputChange(event) {
    setWebhookUrl(event.currentTarget.value);
    setValidatedUrl("");
    setInputError("");
    setStatus(null);
  }

  function prepareDelete(event) {
    event.preventDefault();
    if (deleting) return;

    try {
      const normalized = normalizeWebhookUrl(webhookUrl);
      setInputError("");
      setStatus(null);
      setValidatedUrl(normalized);
    } catch (error) {
      setValidatedUrl("");
      setInputError(error.message);
      inputRef.current?.focus();
    }
  }

  function cancelDelete() {
    setValidatedUrl("");
  }

  async function confirmDelete() {
    if (!validatedUrl || deleting) return;

    setDeleting(true);
    setStatus({ type: "pending", message: "Sending the DELETE request to Discord…" });

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch(validatedUrl, {
        method: "DELETE",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(getDeleteError(response.status));
      }

      setWebhookUrl("");
      setValidatedUrl("");
      setInputError("");
      setStatus({
        type: "success",
        message: "Webhook deleted. Discord confirmed the request."
      });
    } catch (error) {
      let message;

      if (error.name === "AbortError") {
        message = "The request timed out. Check Discord before retrying; the DELETE may already have reached Discord.";
      } else if (error instanceof TypeError) {
        message = "The browser could not read Discord’s response. This may be a network or CORS restriction. Check whether the webhook still exists before retrying.";
      } else {
        message = error.message || "The request could not be completed.";
      }

      setStatus({ type: "error", message });
      setValidatedUrl("");
    } finally {
      window.clearTimeout(timeoutId);
      setDeleting(false);
    }
  }

  return (
    <div className="app">
      <header className="global-header">
        <div className="global-header__inner">
          <a className="brand-home" href={import.meta.env.BASE_URL} aria-label="fwhooks home">
            <img src={import.meta.env.BASE_URL + "mark.svg"} alt="" width="28" height="28" />
          </a>
          <a className="brand-name" href={import.meta.env.BASE_URL}>fwhooks</a>
          <span className="header-divider" aria-hidden="true">/</span>
          <a className="repository-name" href={REPOSITORY_URL} target="_blank" rel="noreferrer">
            discord-webhook.deleter
          </a>
          <a className="header-repository-link" href={REPOSITORY_URL} target="_blank" rel="noreferrer">
            View repository <span aria-hidden="true">↗</span>
          </a>
        </div>
      </header>

      <main className="page-shell">
        <div className="repo-breadcrumb" aria-label="Repository">
          <a href="https://github.com/a11yluv" target="_blank" rel="noreferrer">a11yluv</a>
          <span className="breadcrumb-separator">/</span>
          <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">discord-webhook.deleter</a>
          <span className="repo-visibility">Public</span>
        </div>

        <section className="page-heading">
          <div>
            <h1>Webhook deleter</h1>
            <p>Remove one incoming Discord webhook using its token URL.</p>
          </div>
          <span className="page-badge">Browser only</span>
        </section>

        <div className="content-grid">
          <section className="primary-column" aria-labelledby="delete-heading">
            <div className="panel">
              <div className="panel-heading">
                <div>
                  <h2 id="delete-heading">Delete webhook</h2>
                  <p>Paste the full webhook URL to revoke it permanently.</p>
                </div>
                <span className="danger-label">Danger zone</span>
              </div>

              <div className="panel-body">
                <form onSubmit={prepareDelete} noValidate>
                  <FormControl className="form-control" required>
                    <FormControl.Label htmlFor="webhook-url">Webhook URL</FormControl.Label>
                    <TextInput
                      ref={inputRef}
                      id="webhook-url"
                      name="webhook-url"
                      type="text"
                      value={webhookUrl}
                      onChange={handleInputChange}
                      placeholder="https://discord.com/api/webhooks/..."
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      monospace
                      className="webhook-input"
                      block
                      size="large"
                      validationStatus={inputError ? "error" : undefined}
                      aria-describedby="webhook-caption"
                    />
                    <FormControl.Caption id="webhook-caption">
                      Incoming webhooks only. Supports stable, legacy, Canary, and PTB URLs, including GitHub/Slack integration links.
                    </FormControl.Caption>
                    {inputError ? (
                      <FormControl.Validation variant="error">
                        {inputError}
                      </FormControl.Validation>
                    ) : null}
                  </FormControl>

                  <div className="form-actions">
                    <Button
                      type="submit"
                      variant="danger"
                      size="medium"
                      disabled={!webhookUrl.trim() || deleting}
                    >
                      Delete webhook
                    </Button>
                  </div>
                </form>

                {validatedUrl ? (
                  <section className="confirmation" aria-live="polite" aria-labelledby="confirm-heading">
                    <div className="confirmation-copy">
                      <h3 id="confirm-heading">Confirm permanent deletion</h3>
                      <p>This cannot be undone. Any service using this webhook will stop receiving messages.</p>
                    </div>
                    <div className="confirmation-actions">
                      <Button type="button" variant="default" onClick={cancelDelete} disabled={deleting}>
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={confirmDelete}
                        loading={deleting}
                        loadingAnnouncement="Deleting webhook"
                        disabled={deleting}
                      >
                        Confirm deletion
                      </Button>
                    </div>
                  </section>
                ) : null}

                {status ? (
                  <div className={"status-message status-message--" + status.type} role={status.type === "error" ? "alert" : "status"} aria-live="polite">
                    <span className="status-indicator" aria-hidden="true" />
                    <span>{status.message}</span>
                  </div>
                ) : null}
              </div>
            </div>

            <p className="privacy-line">
              Your URL stays in this tab and is sent directly to Discord only after confirmation.
            </p>
          </section>

          <aside className="sidebar" aria-label="Request information">
            <section className="sidebar-panel">
              <h2>Request details</h2>
              <dl className="details-list">
                <div>
                  <dt>Method</dt>
                  <dd><code className="method-code">DELETE</code></dd>
                </div>
                <div>
                  <dt>URL hosts</dt>
                  <dd>4 approved hosts</dd>
                </div>
                <div>
                  <dt>Webhook type</dt>
                  <dd>Incoming (type 1)</dd>
                </div>
                <div>
                  <dt>Server storage</dt>
                  <dd>None</dd>
                </div>
              </dl>
            </section>

            <section className="sidebar-panel sidebar-panel--note">
              <h2>Before you delete</h2>
              <p>Incoming (type 1) webhooks use a token URL. Channel Follower (type 2) and Application (type 3) webhooks need authenticated management and cannot be deleted with this form.</p>
              <a href="https://discord.com/developers/docs/resources/webhook#delete-webhook-with-token" target="_blank" rel="noreferrer">
                Discord API reference <span aria-hidden="true">↗</span>
              </a>
            </section>
          </aside>
        </div>

        <footer className="page-footer">
          <span>fwhooks</span>
          <span>Open source · No backend · No URL storage</span>
          <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">Source code</a>
        </footer>
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <ThemeProvider colorMode="night" nightScheme="dark_dimmed">
    <BaseStyles>
      <App />
    </BaseStyles>
  </ThemeProvider>
);
