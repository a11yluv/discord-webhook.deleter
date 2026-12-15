use axum::{
    extract::State,
    http::{
        header::{self, HeaderName, HeaderValue},
        HeaderMap, Method, StatusCode,
    },
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use reqwest::{redirect::Policy, Client};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    env,
    net::SocketAddr,
    sync::Arc,
};
use subtle::ConstantTimeEq;
use tower_http::cors::{AllowOrigin, CorsLayer};
use url::Url;

const DISCORD_API: &str = "https://discord.com/api/v10";
const MAX_BATCH_SIZE: usize = 10;
const MAX_MESSAGE_LENGTH: usize = 1500;

#[derive(Clone)]
struct AppState {
    http: Client,
    bot_token: Option<String>,
    access_key: Option<String>,
}

#[derive(Deserialize)]
struct InspectRequest {
    webhook_urls: Vec<String>,
}

#[derive(Deserialize)]
struct PurgeRequest {
    webhook_urls: Vec<String>,
    announce_message: Option<String>,
    dry_run: bool,
    confirmed: bool,
}

#[derive(Deserialize)]
struct DiscordWebhook {
    id: String,
    name: Option<String>,
    channel_id: Option<String>,
    guild_id: Option<String>,
    #[serde(rename = "type")]
    webhook_type: Option<u8>,
}

#[derive(Serialize)]
struct WebhookResult {
    id: Option<String>,
    name: Option<String>,
    guild_id: Option<String>,
    channel_id: Option<String>,
    status: String,
    detail: Option<String>,
}

impl WebhookResult {
    fn from_webhook(webhook: &DiscordWebhook, status: &str, detail: Option<String>) -> Self {
        Self {
            id: Some(webhook.id.clone()),
            name: webhook.name.clone(),
            guild_id: webhook.guild_id.clone(),
            channel_id: webhook.channel_id.clone(),
            status: status.to_string(),
            detail,
        }
    }

    fn failure(status: &str, detail: impl Into<String>) -> Self {
        Self {
            id: None,
            name: None,
            guild_id: None,
            channel_id: None,
            status: status.to_string(),
            detail: Some(detail.into()),
        }
    }
}

fn require_access_key(headers: &HeaderMap, state: &AppState) -> Result<(), (StatusCode, String)> {
    let expected = state
        .access_key
        .as_deref()
        .filter(|value| !value.is_empty())
        .ok_or((
            StatusCode::SERVICE_UNAVAILABLE,
            "FWHOOKS_ACCESS_KEY is not configured on the service.".to_string(),
        ))?;

    let provided = headers
        .get("x-fwhooks-key")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("");

    if provided.as_bytes().ct_eq(expected.as_bytes()).unwrap_u8() == 1 {
        Ok(())
    } else {
        Err((
            StatusCode::UNAUTHORIZED,
            "The service access key was not accepted.".to_string(),
        ))
    }
}

fn validate_batch(urls: &[String]) -> Result<(), (StatusCode, String)> {
    if urls.is_empty() {
        return Err((StatusCode::BAD_REQUEST, "Add at least one webhook URL.".to_string()));
    }
    if urls.len() > MAX_BATCH_SIZE {
        return Err((
            StatusCode::BAD_REQUEST,
            format!("A cleanup batch can contain up to {MAX_BATCH_SIZE} links."),
        ));
    }
    Ok(())
}

fn parse_webhook_url(raw: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw.trim()).map_err(|_| "That is not a valid URL.".to_string())?;

    if parsed.scheme() != "https"
        || parsed.host_str() != Some("discord.com")
        || parsed.port().is_some()
        || parsed.query().is_some()
        || parsed.fragment().is_some()
        || !parsed.username().is_empty()
        || parsed.password().is_some()
    {
        return Err("Use a direct https://discord.com webhook URL.".to_string());
    }

    let segments: Vec<&str> = parsed
        .path_segments()
        .ok_or_else(|| "The webhook URL path is invalid.".to_string())?
        .collect();

    if segments.len() != 4
        || segments[0] != "api"
        || segments[1] != "webhooks"
        || segments[2].is_empty()
        || !segments[2].chars().all(|character| character.is_ascii_digit())
        || segments[3].is_empty()
    {
        return Err("Expected /api/webhooks/{webhook_id}/{webhook_token}.".to_string());
    }

    Ok(parsed)
}

async fn fetch_webhook(http: &Client, url: &Url) -> Result<DiscordWebhook, String> {
    let response = http
        .get(url.clone())
        .send()
        .await
        .map_err(|_| "Could not reach Discord.".to_string())?;

    if !response.status().is_success() {
        return Err(format!("Discord returned HTTP {}.", response.status().as_u16()));
    }

    response
        .json::<DiscordWebhook>()
        .await
        .map_err(|_| "Discord returned an unreadable webhook response.".to_string())
}

async fn health() -> impl IntoResponse {
    Json(json!({
        "ok": true,
        "service": "fwhooks-api",
        "version": env!("CARGO_PKG_VERSION")
    }))
}

async fn inspect(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<InspectRequest>,
) -> Result<Json<Value>, (StatusCode, String)> {
    require_access_key(&headers, &state)?;
    validate_batch(&payload.webhook_urls)?;

    let mut items = Vec::with_capacity(payload.webhook_urls.len());

    for raw in &payload.webhook_urls {
        let parsed = match parse_webhook_url(raw) {
            Ok(url) => url,
            Err(reason) => {
                items.push(WebhookResult::failure("invalid", reason));
                continue;
            }
        };

        match fetch_webhook(&state.http, &parsed).await {
            Ok(webhook) if webhook.webhook_type == Some(1) => {
                items.push(WebhookResult::from_webhook(&webhook, "ready", None));
            }
            Ok(webhook) => {
                items.push(WebhookResult::from_webhook(
                    &webhook,
                    "unsupported_type",
                    Some("Only incoming webhooks can be reviewed by this tool.".to_string()),
                ));
            }
            Err(reason) => items.push(WebhookResult::failure("unavailable", reason)),
        }
    }

    Ok(Json(json!({ "items": items })))
}

async fn send_bot_notice(
    http: &Client,
    bot_token: &str,
    channel_id: &str,
    message: &str,
) -> Result<(), String> {
    let endpoint = format!("{DISCORD_API}/channels/{channel_id}/messages");
    let response = http
        .post(endpoint)
        .header("Authorization", format!("Bot {bot_token}"))
        .json(&json!({
            "content": message,
            "allowed_mentions": { "parse": [] }
        }))
        .send()
        .await
        .map_err(|_| "The bot could not reach Discord to post the notice.".to_string())?;

    if response.status().is_success() {
        Ok(())
    } else {
        Err(format!(
            "The bot could not post the notice (HTTP {}).",
            response.status().as_u16()
        ))
    }
}

async fn purge(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<PurgeRequest>,
) -> Result<Json<Value>, (StatusCode, String)> {
    require_access_key(&headers, &state)?;
    validate_batch(&payload.webhook_urls)?;

    let message = payload
        .announce_message
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());

    if let Some(text) = message {
        if text.chars().count() > MAX_MESSAGE_LENGTH {
            return Err((
                StatusCode::BAD_REQUEST,
                format!("The notice must be {MAX_MESSAGE_LENGTH} characters or fewer."),
            ));
        }
        if !payload.dry_run && state.bot_token.is_none() {
            return Err((
                StatusCode::SERVICE_UNAVAILABLE,
                "Set DISCORD_BOT_TOKEN on the Rust service to post notices as the bot.".to_string(),
            ));
        }
    }

    if !payload.dry_run && !payload.confirmed {
        return Err((
            StatusCode::BAD_REQUEST,
            "Confirm the cleanup before requesting removal.".to_string(),
        ));
    }

    let mut items = Vec::with_capacity(payload.webhook_urls.len());
    let mut announced_channels = HashSet::<String>::new();
    let mut processed_ids = HashSet::<String>::new();

    for raw in &payload.webhook_urls {
        let parsed = match parse_webhook_url(raw) {
            Ok(url) => url,
            Err(reason) => {
                items.push(WebhookResult::failure("invalid", reason));
                continue;
            }
        };

        let webhook = match fetch_webhook(&state.http, &parsed).await {
            Ok(webhook) => webhook,
            Err(reason) => {
                items.push(WebhookResult::failure("unavailable", reason));
                continue;
            }
        };

        if webhook.webhook_type != Some(1) {
            items.push(WebhookResult::from_webhook(
                &webhook,
                "unsupported_type",
                Some("Only incoming webhooks can be removed by this tool.".to_string()),
            ));
            continue;
        }

        if !processed_ids.insert(webhook.id.clone()) {
            items.push(WebhookResult::from_webhook(
                &webhook,
                "duplicate",
                Some("This webhook was already included in the batch.".to_string()),
            ));
            continue;
        }

        if payload.dry_run {
            items.push(WebhookResult::from_webhook(
                &webhook,
                "would_delete",
                Some("Preview only. No message was sent and no change was made.".to_string()),
            ));
            continue;
        }

        if let Some(text) = message {
            let channel_id = match webhook.channel_id.as_deref() {
                Some(channel_id) => channel_id,
                None => {
                    items.push(WebhookResult::from_webhook(
                        &webhook,
                        "announcement_failed",
                        Some("Discord did not return a channel for this webhook, so it was left untouched.".to_string()),
                    ));
                    continue;
                }
            };

            if announced_channels.insert(channel_id.to_string()) {
                let token = state.bot_token.as_deref().expect("checked above");
                if let Err(reason) = send_bot_notice(&state.http, token, channel_id, text).await {
                    items.push(WebhookResult::from_webhook(
                        &webhook,
                        "announcement_failed",
                        Some(format!("{reason} The webhook was left untouched.")),
                    ));
                    continue;
                }
            }
        }

        let response = state
            .http
            .delete(parsed)
            .send()
            .await
            .map_err(|_| {
                (
                    StatusCode::BAD_GATEWAY,
                    "Discord could not be reached during removal.".to_string(),
                )
            })?;

        if response.status().is_success() {
            items.push(WebhookResult::from_webhook(&webhook, "deleted", None));
        } else {
            items.push(WebhookResult::from_webhook(
                &webhook,
                "delete_failed",
                Some(format!(
                    "Discord returned HTTP {} during removal.",
                    response.status().as_u16()
                )),
            ));
        }
    }

    Ok(Json(json!({ "items": items })))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();

    let allowed_origins = env::var("FRONTEND_ORIGINS")
        .unwrap_or_else(|_| {
            "https://a11yluv.github.io,http://localhost:5500,http://127.0.0.1:5500".to_string()
        })
        .split(',')
        .filter_map(|origin| HeaderValue::from_str(origin.trim()).ok())
        .collect::<Vec<_>>();

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(allowed_origins))
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([
            header::CONTENT_TYPE,
            HeaderName::from_static("x-fwhooks-key"),
        ]);

    let http = Client::builder()
        .user_agent("fwhooks-api/0.1")
        .redirect(Policy::none())
        .build()?;

    let state = Arc::new(AppState {
        http,
        bot_token: env::var("DISCORD_BOT_TOKEN")
            .ok()
            .filter(|value| !value.trim().is_empty()),
        access_key: env::var("FWHOOKS_ACCESS_KEY")
            .ok()
            .filter(|value| !value.trim().is_empty()),
    });

    let app = Router::new()
        .route("/health", get(health))
        .route("/api/webhooks/inspect", post(inspect))
        .route("/api/webhooks/purge", post(purge))
        .layer(cors)
        .with_state(state);

    let port = env::var("PORT")
        .ok()
        .and_then(|value| value.parse::<u16>().ok())
        .unwrap_or(8080);
    let address = SocketAddr::from(([0, 0, 0, 0], port));
    let listener = tokio::net::TcpListener::bind(address).await?;

    println!("fwhooks API listening on {address}");
    axum::serve(listener, app).await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::parse_webhook_url;

    #[test]
    fn accepts_a_discord_incoming_webhook_url() {
        let parsed = parse_webhook_url(
            "https://discord.com/api/webhooks/123456789012345678/aSecretToken",
        );
        assert!(parsed.is_ok());
    }

    #[test]
    fn rejects_other_hosts() {
        let parsed = parse_webhook_url(
            "https://example.com/api/webhooks/123456789012345678/aSecretToken",
        );
        assert!(parsed.is_err());
    }

    #[test]
    fn rejects_extra_path_segments() {
        let parsed = parse_webhook_url(
            "https://discord.com/api/webhooks/123456789012345678/aSecretToken/extra",
        );
        assert!(parsed.is_err());
    }
}
