//! File manager Anime: metadata file disimpan di SQLite lokal,
//! Telegram hanya dipakai sebagai penyimpanan.
//!
//! Ada dua sumber file:
//! - `saved`  : Saved Messages (dirapikan lewat database lokal)
//! - `gudang` : channel "Gudang Pribadi" (hasil upload dari aplikasi)
//!
//! Modul ini tidak pernah mengubah atau menghapus file di Telegram;
//! operasi hapus hanya menghapus baris metadata lokal.

pub mod parser;

use axum::{
    Json, Router,
    extract::{Path, Query, State},
    http::StatusCode,
    routing::{get, patch, post},
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};
use uuid::Uuid;

use parser::{ParsedAnimeFile, infer_file_type, parse_anime_filename};

pub const SOURCE_SAVED: &str = "saved";
pub const SOURCE_GUDANG: &str = "gudang";

type ApiResult<T> = Result<T, (StatusCode, String)>;

#[derive(Debug, Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct AnimeFile {
    pub id: String,
    pub source: String,
    pub telegram_message_id: Option<i64>,
    pub telegram_file_id: Option<String>,
    pub file_name_asli: String,
    pub anime_title: String,
    pub season: i64,
    pub episode: Option<i64>,
    pub file_type: String,
    pub file_size: i64,
    pub thumbnail_path: Option<String>,
    pub uploaded_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateAnimeFileDto {
    /// `saved` (default) atau `gudang`.
    pub source: Option<String>,
    pub telegram_message_id: Option<i64>,
    pub telegram_file_id: Option<String>,
    pub file_name_asli: String,
    /// Kalau diisi, parser tidak dipakai (mis. dipaksa `"Unsorted"` saat migrasi).
    pub anime_title: Option<String>,
    pub season: Option<i64>,
    pub episode: Option<i64>,
    pub file_type: Option<String>,
    pub file_size: Option<i64>,
    pub thumbnail_path: Option<String>,
    pub uploaded_at: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAnimeFileDto {
    pub anime_title: Option<String>,
    pub season: Option<i64>,
    pub episode: Option<i64>,
    pub file_type: Option<String>,
    pub thumbnail_path: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParseFilenameDto {
    pub file_name: String,
}

#[derive(Debug, Default, Deserialize)]
pub struct ListQuery {
    /// Cari di judul anime atau nama file asli.
    pub search: Option<String>,
    /// Filter sumber: `saved` / `gudang`.
    pub source: Option<String>,
    pub title: Option<String>,
    pub season: Option<i64>,
}

pub fn routes() -> Router<SqlitePool> {
    Router::new()
        .route(
            "/",
            get(list_anime_files)
                .post(create_anime_file)
                .delete(clear_anime_files),
        )
        .route("/parse", post(parse_filename))
        .route("/:id", patch(update_anime_file).delete(delete_anime_file))
}

fn internal(err: sqlx::Error) -> (StatusCode, String) {
    (StatusCode::INTERNAL_SERVER_ERROR, err.to_string())
}

fn bad_request(message: &str) -> (StatusCode, String) {
    (StatusCode::BAD_REQUEST, message.to_string())
}

fn normalize_source(value: Option<&str>) -> String {
    match value.map(str::trim) {
        Some(value) if value.eq_ignore_ascii_case(SOURCE_GUDANG) => SOURCE_GUDANG.to_string(),
        _ => SOURCE_SAVED.to_string(),
    }
}

fn valid_file_type(value: Option<String>) -> Option<String> {
    value.filter(|kind| {
        matches!(kind.as_str(), "video" | "image" | "audio" | "document")
    })
}

async fn list_anime_files(
    State(pool): State<SqlitePool>,
    Query(query): Query<ListQuery>,
) -> ApiResult<Json<Vec<AnimeFile>>> {
    let search = query
        .search
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!("%{s}%"));
    let source = query
        .source
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| normalize_source(Some(s)));
    let title = query
        .title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let rows = sqlx::query_as::<_, AnimeFile>(
        "SELECT id, source, telegram_message_id, telegram_file_id, file_name_asli,
                anime_title, season, episode, file_type, file_size, thumbnail_path,
                uploaded_at
         FROM anime_files
         WHERE (? IS NULL OR anime_title LIKE ? OR file_name_asli LIKE ?)
           AND (? IS NULL OR source = ?)
           AND (? IS NULL OR anime_title = ?)
           AND (? IS NULL OR season = ?)
         ORDER BY source, anime_title COLLATE NOCASE, season, COALESCE(episode, 0),
                  uploaded_at",
    )
    .bind(&search)
    .bind(&search)
    .bind(&search)
    .bind(&source)
    .bind(&source)
    .bind(&title)
    .bind(&title)
    .bind(query.season)
    .bind(query.season)
    .fetch_all(&pool)
    .await
    .map_err(internal)?;

    Ok(Json(rows))
}

const SELECT_EXISTING: &str = "SELECT id, source, telegram_message_id, telegram_file_id,
        file_name_asli, anime_title, season, episode, file_type, file_size,
        thumbnail_path, uploaded_at
    FROM anime_files WHERE source = ? AND telegram_message_id = ?";

async fn create_anime_file(
    State(pool): State<SqlitePool>,
    Json(payload): Json<CreateAnimeFileDto>,
) -> ApiResult<(StatusCode, Json<AnimeFile>)> {
    let file_name = payload.file_name_asli.trim().to_string();
    if file_name.is_empty() {
        return Err(bad_request("file_name_asli wajib diisi."));
    }
    let source = normalize_source(payload.source.as_deref());

    // Idempotensi migrasi: satu pesan Telegram hanya tercatat sekali per sumber.
    if let Some(message_id) = payload.telegram_message_id {
        let existing = sqlx::query_as::<_, AnimeFile>(SELECT_EXISTING)
            .bind(&source)
            .bind(message_id)
            .fetch_optional(&pool)
            .await
            .map_err(internal)?;
        if let Some(existing) = existing {
            return Ok((StatusCode::OK, Json(existing)));
        }
    }

    let (anime_title, season, episode) = match payload.anime_title.as_deref().map(str::trim) {
        Some(title) if !title.is_empty() => (
            title.to_string(),
            payload.season.unwrap_or(1),
            payload.episode,
        ),
        _ => {
            let parsed = parse_anime_filename(&file_name);
            (
                parsed.anime_title,
                payload.season.unwrap_or(parsed.season),
                payload.episode.or(parsed.episode),
            )
        }
    };

    let anime = AnimeFile {
        id: Uuid::now_v7().to_string(),
        source,
        telegram_message_id: payload.telegram_message_id,
        telegram_file_id: payload.telegram_file_id,
        file_name_asli: file_name.clone(),
        anime_title,
        season,
        episode,
        file_type: valid_file_type(payload.file_type)
            .unwrap_or_else(|| infer_file_type(&file_name).to_string()),
        file_size: payload.file_size.unwrap_or(0),
        thumbnail_path: payload.thumbnail_path,
        uploaded_at: payload.uploaded_at.unwrap_or_else(|| Utc::now().to_rfc3339()),
    };

    sqlx::query(
        "INSERT INTO anime_files (id, source, telegram_message_id, telegram_file_id,
                file_name_asli, anime_title, season, episode, file_type, file_size,
                thumbnail_path, uploaded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&anime.id)
    .bind(&anime.source)
    .bind(anime.telegram_message_id)
    .bind(&anime.telegram_file_id)
    .bind(&anime.file_name_asli)
    .bind(&anime.anime_title)
    .bind(anime.season)
    .bind(anime.episode)
    .bind(&anime.file_type)
    .bind(anime.file_size)
    .bind(&anime.thumbnail_path)
    .bind(&anime.uploaded_at)
    .execute(&pool)
    .await
    .map_err(internal)?;

    Ok((StatusCode::CREATED, Json(anime)))
}

async fn parse_filename(Json(payload): Json<ParseFilenameDto>) -> Json<ParsedAnimeFile> {
    Json(parse_anime_filename(&payload.file_name))
}

async fn update_anime_file(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateAnimeFileDto>,
) -> ApiResult<StatusCode> {
    let title = payload
        .anime_title
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let file_type = valid_file_type(payload.file_type);

    let res = sqlx::query(
        "UPDATE anime_files SET
            anime_title = COALESCE(?, anime_title),
            season = COALESCE(?, season),
            episode = COALESCE(?, episode),
            file_type = COALESCE(?, file_type),
            thumbnail_path = COALESCE(?, thumbnail_path)
         WHERE id = ?",
    )
    .bind(title)
    .bind(payload.season)
    .bind(payload.episode)
    .bind(&file_type)
    .bind(&payload.thumbnail_path)
    .bind(&id)
    .execute(&pool)
    .await
    .map_err(internal)?;

    if res.rows_affected() == 0 {
        return Err((StatusCode::NOT_FOUND, "File anime tidak ditemukan.".into()));
    }
    Ok(StatusCode::OK)
}

async fn delete_anime_file(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
) -> ApiResult<StatusCode> {    // Hanya metadata lokal yang dihapus; file di Telegram tidak disentuh.
    let res = sqlx::query("DELETE FROM anime_files WHERE id = ?")
        .bind(&id)
        .execute(&pool)
        .await
        .map_err(internal)?;

    if res.rows_affected() == 0 {
        return Err((StatusCode::NOT_FOUND, "File anime tidak ditemukan.".into()));
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn clear_anime_files(State(pool): State<SqlitePool>) -> ApiResult<StatusCode> {
    // Hanya metadata lokal yang dihapus; file di Telegram tidak disentuh.
    sqlx::query("DELETE FROM anime_files")
        .execute(&pool)
        .await
        .map_err(internal)?;
    Ok(StatusCode::NO_CONTENT)
}
