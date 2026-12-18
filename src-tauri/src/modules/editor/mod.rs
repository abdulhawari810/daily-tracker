use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, patch},
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};
use std::{collections::HashSet, path::PathBuf, sync::OnceLock};
use uuid::Uuid;

/// Folder tempat file TXT per entri disimpan
/// (Downloads/DailyTracker). Di-set sekali dari lib.rs saat start.
static TXT_DIR: OnceLock<PathBuf> = OnceLock::new();

pub fn set_txt_dir(path: PathBuf) {
    let _ = TXT_DIR.set(path);
}

fn txt_dir() -> PathBuf {
    TXT_DIR.get().cloned().unwrap_or_else(|| PathBuf::from("."))
}

#[derive(Debug, Serialize, FromRow)]
pub struct EditorEntry {
    pub id: String,
    pub title: Option<String>,
    pub content: String,
    pub file_name: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct EditorFilesInfo {
    pub dir: String,
    pub count: usize,
}

#[derive(Debug, Deserialize)]
pub struct CreateEntryDto {
    pub title: Option<String>,
    pub content: String,
    pub file_name: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateEntryDto {
    pub title: Option<String>,
    pub content: Option<String>,
    pub file_name: Option<String>,
}

pub fn routes() -> Router<SqlitePool> {
    Router::new()
        .route("/", get(list_entries).post(create_entry))
        .route("/file", get(get_files_info))
        .route("/:id", patch(update_entry).delete(delete_entry))
}

async fn fetch_entries(pool: &SqlitePool) -> Result<Vec<EditorEntry>, sqlx::Error> {
    sqlx::query_as::<_, EditorEntry>(
        "SELECT id, title, content, file_name, created_at, updated_at
         FROM editor_entries
         ORDER BY created_at ASC",
    )
    .fetch_all(pool)
    .await
}

async fn fetch_entry(pool: &SqlitePool, id: &str) -> Result<Option<EditorEntry>, sqlx::Error> {
    sqlx::query_as::<_, EditorEntry>(
        "SELECT id, title, content, file_name, created_at, updated_at
         FROM editor_entries
         WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
}

fn derive_title(content: &str) -> Option<String> {
    content
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(|line| line.chars().take(80).collect())
}

fn sanitize_file_name(raw: &str) -> String {
    let trimmed = raw.trim();
    let without_ext = trimmed
        .strip_suffix(".txt")
        .or_else(|| trimmed.strip_suffix(".TXT"))
        .unwrap_or(trimmed);

    let cleaned: String = without_ext
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();

    let cleaned = cleaned
        .trim()
        .trim_matches('.')
        .chars()
        .take(80)
        .collect::<String>();

    if cleaned.is_empty() {
        "catatan".to_string()
    } else {
        cleaned
    }
}

fn legacy_file_name(entry: &EditorEntry) -> String {
    let short_id: String = entry.id.chars().take(8).collect();
    format!("catatan-{short_id}.txt")
}

/// Nama file unik terhadap entri lain DAN terhadap file lain di folder
/// (folder yang sama dipakai untuk file hasil Local Share).
async fn resolve_file_name(
    pool: &SqlitePool,
    desired: &str,
    exclude_id: Option<&str>,
) -> Result<String, StatusCode> {
    let base = sanitize_file_name(desired);

    let existing: Vec<Option<String>> =
        sqlx::query_scalar("SELECT file_name FROM editor_entries WHERE id != ?")
            .bind(exclude_id.unwrap_or(""))
            .fetch_all(pool)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let taken: HashSet<String> = existing.into_iter().flatten().collect();
    let dir = txt_dir();

    let mut candidate = format!("{base}.txt");
    let mut index = 2;
    while taken.contains(&candidate) || dir.join(&candidate).exists() {
        candidate = format!("{base} ({index}).txt");
        index += 1;
    }

    Ok(candidate)
}

async fn write_entry_file(file_name: &str, content: &str) -> Result<(), StatusCode> {
    let dir = txt_dir();
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let body = format!("{}\n", content.trim_end());
    tokio::fs::write(dir.join(file_name), body)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

async fn remove_entry_file(file_name: &str) {
    let _ = tokio::fs::remove_file(txt_dir().join(file_name)).await;
}

async fn list_entries(
    State(pool): State<SqlitePool>,
) -> Result<Json<Vec<EditorEntry>>, StatusCode> {
    let rows = fetch_entries(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(rows))
}

async fn get_files_info(
    State(pool): State<SqlitePool>,
) -> Result<Json<EditorFilesInfo>, StatusCode> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM editor_entries")
        .fetch_one(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(EditorFilesInfo {
        dir: txt_dir().to_string_lossy().to_string(),
        count: count.max(0) as usize,
    }))
}

async fn create_entry(
    State(pool): State<SqlitePool>,
    Json(payload): Json<CreateEntryDto>,
) -> Result<(StatusCode, Json<EditorEntry>), StatusCode> {
    let content = payload.content.trim().to_string();
    if content.is_empty() {
        return Err(StatusCode::BAD_REQUEST);
    }

    let id = Uuid::now_v7().to_string();
    let now = Utc::now().to_rfc3339();
    let title = payload.title.or_else(|| derive_title(&content));

    let desired = payload
        .file_name
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
        .or_else(|| title.clone())
        .unwrap_or_else(|| "catatan".to_string());

    let file_name = resolve_file_name(&pool, &desired, None).await?;
    write_entry_file(&file_name, &content).await?;

    sqlx::query(
        "INSERT INTO editor_entries (id, title, content, file_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&title)
    .bind(&content)
    .bind(&file_name)
    .bind(&now)
    .bind(&now)
    .execute(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok((
        StatusCode::CREATED,
        Json(EditorEntry {
            id,
            title,
            content,
            file_name: Some(file_name),
            created_at: now.clone(),
            updated_at: now,
        }),
    ))
}

async fn update_entry(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
    Json(payload): Json<UpdateEntryDto>,
) -> Result<StatusCode, StatusCode> {
    let old = fetch_entry(&pool, &id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;

    let old_file_name = old
        .file_name
        .clone()
        .unwrap_or_else(|| legacy_file_name(&old));

    let content = payload
        .content
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| old.content.clone());

    let title = payload.title.or_else(|| old.title.clone());

    let new_file_name = match payload
        .file_name
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        Some(raw) => {
            let base = sanitize_file_name(raw);
            if format!("{base}.txt") == old_file_name {
                old_file_name.clone()
            } else {
                resolve_file_name(&pool, &base, Some(&id)).await?
            }
        }
        None => old_file_name.clone(),
    };

    write_entry_file(&new_file_name, &content).await?;
    if new_file_name != old_file_name {
        remove_entry_file(&old_file_name).await;
    }

    let now = Utc::now().to_rfc3339();
    sqlx::query(
        "UPDATE editor_entries SET
            title = ?,
            content = ?,
            file_name = ?,
            updated_at = ?
         WHERE id = ?",
    )
    .bind(&title)
    .bind(&content)
    .bind(&new_file_name)
    .bind(&now)
    .bind(&id)
    .execute(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(StatusCode::OK)
}

async fn delete_entry(
    State(pool): State<SqlitePool>,
    Path(id): Path<String>,
) -> Result<StatusCode, StatusCode> {
    let old = fetch_entry(&pool, &id)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
        .ok_or(StatusCode::NOT_FOUND)?;

    if let Some(file_name) = old.file_name {
        remove_entry_file(&file_name).await;
    }

    sqlx::query("DELETE FROM editor_entries WHERE id = ?")
        .bind(&id)
        .execute(&pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(StatusCode::NO_CONTENT)
}
