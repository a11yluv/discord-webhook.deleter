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
  const [deleteUrl, setDeleteUrl] = useState("");
  const [inputError, setInputError] = useState("");
  const [status, setStatus] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const inputRef = useRef(null);

  function handleChange(event) {
    setWebhookUrl(event.currentTarget.value);
    setDeleteUrl("");
    setInputError("");
    setStatus(null);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (deleting) return;

    try {
      setDeleteUrl(normalizeWebhookUrl(webhookUrl));
      setInputError("");
      setStatus(null);
    } catch (error) {
      setDeleteUrl("");
      setInputError(error.message);
      inputRef.current?.focus();
    }
  }

  async function handleDelete() {
    if (!deleteUrl || deleting) return;

    setDeleting(true);
    setStatus({ type: "pending", message: "Deleting webhook…" });

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch(deleteUrl, {
        method: "DELETE",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal
      });

      if (!response.ok) throw new Error(getDeleteError(response.status));

      setWebhookUrl("");
      setDeleteUrl("");
      setInputError("");
      setStatus({ type: "success", message: "Webhook deleted." });
    } catch (error) {
      let message = error.message || "The request failed.";

      if (error.name === "AbortError") {
        message = "Request timed out. Check Discord before trying again.";
      } else if (error instanceof TypeError) {
        message = "Discord's response could not be read. This may be a network or CORS issue. Check the webhook before retrying.";
      }

      setStatus({ type: "error", message });
      setDeleteUrl("");
    } finally {
      window.clearTimeout(timeout);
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
            GitHub <span aria-hidden="true">↗</span>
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
            <p>Delete an incoming Discord webhook.</p>
          </div>
        </section>

        <div className="content-grid">
          <section className="primary-column" aria-labelledby="delete-heading">
            <div className="panel">
              <div className="panel-heading">
                <div>
                  <h2 id="delete-heading">Delete webhook</h2>
                  <p>Paste the webhook URL to continue.</p>
                </div>
                <span className="danger-label">Danger zone</span>
              </div>

              <div className="panel-body">
                <form onSubmit={handleSubmit} noValidate>
                  <FormControl className="form-control" required>
                    <FormControl.Label htmlFor="webhook-url">Webhook URL</FormControl.Label>
                    <TextInput
                      ref={inputRef}
                      id="webhook-url"
                      name="webhook-url"
                      type="text"
                      value={webhookUrl}
                      onChange={handleChange}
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
                      Accepts discord.com, discordapp.com, canary.discord.com and ptb.discord.com.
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

                {deleteUrl ? (
                  <section className="confirmation" aria-live="polite" aria-labelledby="confirm-heading">
                    <div className="confirmation-copy">
                      <h3 id="confirm-heading">Delete this webhook?</h3>
                      <p>This can't be undone. Services using this URL will stop receiving messages.</p>
                    </div>
                    <div className="confirmation-actions">
                      <Button type="button" variant="default" onClick={() => setDeleteUrl("")} disabled={deleting}>
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={handleDelete}
                        loading={deleting}
                        loadingAnnouncement="Deleting webhook"
                        disabled={deleting}
                      >
                        Confirm delete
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
              The URL stays in this tab and is sent to Discord after you confirm.
            </p>
          </section>

          <aside className="sidebar" aria-label="About webhook deletion">
            <section className="sidebar-panel">
              <h2>Request</h2>
              <dl className="details-list">
                <div>
                  <dt>Method</dt>
                  <dd><code className="method-code">DELETE</code></dd>
                </div>
                <div>
                  <dt>API</dt>
                  <dd>Discord</dd>
                </div>
                <div>
                  <dt>Type</dt>
                  <dd>Incoming webhook</dd>
                </div>
              </dl>
            </section>

            <section className="sidebar-panel sidebar-panel--note">
              <h2>Not supported</h2>
              <p>Channel follower and application webhooks use different authenticated endpoints. This form only handles incoming webhooks.</p>
              <a href="https://discord.com/developers/docs/resources/webhook#delete-webhook-with-token" target="_blank" rel="noreferrer">
                Discord API docs <span aria-hidden="true">↗</span>
              </a>
            </section>
          </aside>
        </div>

        <footer className="page-footer">
          <span>fwhooks</span>
          <span>Runs in your browser</span>
          <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">Source</a>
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
