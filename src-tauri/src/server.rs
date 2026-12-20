use axum::{Json, Router, routing::get};
use serde_json::{Value, json};
use sqlx::SqlitePool;
use tokio::net::TcpListener;
use tower_http::cors::{Any, CorsLayer};

use crate::modules;

pub async fn start(listener: TcpListener, pool: SqlitePool) {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let api = Router::new()
        .route("/health", get(health))
        .nest("/anime", modules::anime::routes())
        .nest("/todos", modules::todos::routes())
        .nest("/schedules", modules::schedules::routes())
        .nest("/finance", modules::finance::routes())
        .nest("/editor", modules::editor::routes())
        .nest("/quran", modules::quran::routes())
        .nest("/backup", modules::backup::routes());

    let app = Router::new().nest("/api", api).layer(cors).with_state(pool);

    axum::serve(listener, app)
        .await
        .expect("Server Axum berhenti")
}

async fn health() -> Json<Value> {
    Json(json!({
        "status": "ok"
    }))
}
