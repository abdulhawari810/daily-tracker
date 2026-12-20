use axum::{
    Json, Router,
    extract::State,
    http::StatusCode,
    routing::{get, post},
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};
use std::path::PathBuf;

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct ExportTask {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub daily_note: Option<String>,
    pub status: String,
    pub priority: String,
    pub due_date: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct ExportSchedule {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub description: Option<String>,
    pub category: String,
    pub location: Option<String>,
    pub event_date: String,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub is_all_day: i64,
    pub is_completed: i64,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct ExportFinanceAccount {
    pub id: String,
    pub workspace_id: String,
    pub name: String,
    pub institution: String,
    pub account_type: String,
    pub account_number: Option<String>,
    pub balance: i64,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct ExportFinanceTransaction {
    pub id: String,
    pub workspace_id: String,
    pub account_id: String,
    pub target_account_id: Option<String>,
    pub tx_type: String,
    pub category: String,
    pub title: String,
    pub amount: i64,
    pub tx_date: String,
    pub note: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub deleted_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, FromRow, Clone)]
pub struct ExportAnimeFile {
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

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BackupData {
    #[serde(default)]
    pub tasks: Vec<ExportTask>,
    #[serde(default)]
    pub schedules: Vec<ExportSchedule>,
    #[serde(default)]
    pub finance_accounts: Vec<ExportFinanceAccount>,
    #[serde(default)]
    pub finance_transactions: Vec<ExportFinanceTransaction>,
    #[serde(default)]
    pub anime_files: Vec<ExportAnimeFile>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BackupPayload {
    #[serde(default = "default_app")]
    pub app: String,
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub exported_at: String,
    pub data: BackupData,
}

fn default_app() -> String {
    "daily-tracker".to_string()
}

fn default_version() -> u32 {
    1
}

#[derive(Debug, Deserialize)]
pub struct ImportRequest {
    #[serde(default = "default_mode")]
    pub mode: String, // "merge" | "replace"
    pub backup: BackupPayload,
}

fn default_mode() -> String {
    "merge".to_string()
}

#[derive(Debug, Serialize)]
pub struct ImportSummary {
    pub mode: String,
    pub tasks: usize,
    pub schedules: usize,
    pub finance_accounts: usize,
    pub finance_transactions: usize,
    pub anime_files: usize,
}

#[derive(Debug, Deserialize)]
pub struct SaveBackupFileRequest {
    pub filename: String,
    pub content: String,
}

#[derive(Debug, Serialize)]
pub struct SaveBackupFileResponse {
    pub path: String,
    pub filename: String,
}

#[derive(Debug, Serialize)]
pub struct BackupFileEntry {
    pub filename: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_ts: u64,
}

#[derive(Debug, Deserialize)]
pub struct ReadBackupFileRequest {
    pub path: String,
}

#[derive(Debug, Serialize)]
pub struct ReadBackupFileResponse {
    pub path: String,
    pub filename: String,
    pub content: String,
}

pub fn routes() -> Router<SqlitePool> {
    Router::new()
        .route("/export", get(export_backup))
        .route("/import", post(import_backup))
        .route("/save-file", post(save_backup_file))
        .route("/list-files", get(list_backup_files))
        .route("/read-file", post(read_backup_file))
}

async fn export_backup(State(pool): State<SqlitePool>) -> Result<Json<BackupPayload>, StatusCode> {
    let tasks = sqlx::query_as::<_, ExportTask>(
        "SELECT id, workspace_id, title, daily_note, status, priority, due_date, created_at, updated_at, deleted_at
         FROM tasks
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let schedules = sqlx::query_as::<_, ExportSchedule>(
        "SELECT id, workspace_id, title, description, category, location, event_date, start_time, end_time, is_all_day, is_completed, created_at, updated_at, deleted_at
         FROM schedules
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let finance_accounts = sqlx::query_as::<_, ExportFinanceAccount>(
        "SELECT id, workspace_id, name, institution, account_type, account_number, balance, created_at, updated_at, deleted_at
         FROM finance_accounts
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let finance_transactions = sqlx::query_as::<_, ExportFinanceTransaction>(
        "SELECT id, workspace_id, account_id, target_account_id, tx_type, category, title, amount, tx_date, note, created_at, updated_at, deleted_at
         FROM finance_transactions
         WHERE deleted_at IS NULL
         ORDER BY created_at ASC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let anime_files = sqlx::query_as::<_, ExportAnimeFile>(
        "SELECT id, source, telegram_message_id, telegram_file_id, file_name_asli,
                anime_title, season, episode, file_type, file_size, thumbnail_path,
                uploaded_at
         FROM anime_files
         ORDER BY uploaded_at ASC",
    )
    .fetch_all(&pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(BackupPayload {
        app: "daily-tracker".to_string(),
        version: 1,
        exported_at: Utc::now().to_rfc3339(),
        data: BackupData {
            tasks,
            schedules,
            finance_accounts,
            finance_transactions,
            anime_files,
        },
    }))
}

async fn import_backup(
    State(pool): State<SqlitePool>,
    Json(req): Json<ImportRequest>,
) -> Result<Json<ImportSummary>, StatusCode> {
    let mode = if req.mode == "replace" {
        "replace".to_string()
    } else {
        "merge".to_string()
    };

    let now = Utc::now().to_rfc3339();
    let data = req.backup.data;

    let mut tx = pool
        .begin()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    // Pastikan workspace default tersedia
    sqlx::query(
        "INSERT OR IGNORE INTO workspaces (id, name, type, created_at)
         VALUES ('default-personal', 'Pribadi', 'personal', ?)",
    )
    .bind(&now)
    .execute(&mut *tx)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    if mode == "replace" {
        sqlx::query("DELETE FROM anime_files")
            .execute(&mut *tx)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        sqlx::query("DELETE FROM finance_transactions")
            .execute(&mut *tx)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        sqlx::query("DELETE FROM finance_accounts")
            .execute(&mut *tx)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        sqlx::query("DELETE FROM schedules")
            .execute(&mut *tx)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        sqlx::query("DELETE FROM tasks")
            .execute(&mut *tx)
            .await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }

    let mut count_accounts = 0usize;
    for acc in &data.finance_accounts {
        let ws = if acc.workspace_id.is_empty() {
            "default-personal"
        } else {
            &acc.workspace_id
        };
        sqlx::query(
            "INSERT INTO finance_accounts (id, workspace_id, name, institution, account_type, account_number, balance, created_at, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
             ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                institution = excluded.institution,
                account_type = excluded.account_type,
                account_number = excluded.account_number,
                balance = excluded.balance,
                updated_at = excluded.updated_at,
                deleted_at = NULL",
        )
        .bind(&acc.id)
        .bind(ws)
        .bind(&acc.name)
        .bind(&acc.institution)
        .bind(&acc.account_type)
        .bind(&acc.account_number)
        .bind(acc.balance)
        .bind(if acc.created_at.is_empty() { &now } else { &acc.created_at })
        .bind(if acc.updated_at.is_empty() { &now } else { &acc.updated_at })
        .execute(&mut *tx)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        count_accounts += 1;
    }

    // Jika mode replace dan file backup tidak punya akun sama sekali, buat akun tunai default
    if mode == "replace" && count_accounts == 0 {
        sqlx::query(
            "INSERT OR IGNORE INTO finance_accounts (id, workspace_id, name, institution, account_type, account_number, balance, created_at, updated_at)
             VALUES ('acc-cash-default', 'default-personal', 'Dompet Tunai', 'Tunai (IDR)', 'cash', NULL, 0, ?, ?)",
        )
        .bind(&now)
        .bind(&now)
        .execute(&mut *tx)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }

    let mut count_tx = 0usize;
    for item in &data.finance_transactions {
        let ws = if item.workspace_id.is_empty() {
            "default-personal"
        } else {
            &item.workspace_id
        };
        sqlx::query(
            "INSERT INTO finance_transactions (id, workspace_id, account_id, target_account_id, tx_type, category, title, amount, tx_date, note, created_at, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
             ON CONFLICT(id) DO UPDATE SET
                account_id = excluded.account_id,
                target_account_id = excluded.target_account_id,
                tx_type = excluded.tx_type,
                category = excluded.category,
                title = excluded.title,
                amount = excluded.amount,
                tx_date = excluded.tx_date,
                note = excluded.note,
                updated_at = excluded.updated_at,
                deleted_at = NULL",
        )
        .bind(&item.id)
        .bind(ws)
        .bind(&item.account_id)
        .bind(&item.target_account_id)
        .bind(&item.tx_type)
        .bind(&item.category)
        .bind(&item.title)
        .bind(item.amount)
        .bind(&item.tx_date)
        .bind(&item.note)
        .bind(if item.created_at.is_empty() { &now } else { &item.created_at })
        .bind(if item.updated_at.is_empty() { &now } else { &item.updated_at })
        .execute(&mut *tx)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        count_tx += 1;
    }

    let mut count_tasks = 0usize;
    for task in &data.tasks {
        let ws = if task.workspace_id.is_empty() {
            "default-personal"
        } else {
            &task.workspace_id
        };
        sqlx::query(
            "INSERT INTO tasks (id, workspace_id, title, daily_note, status, priority, due_date, created_at, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                daily_note = excluded.daily_note,
                status = excluded.status,
                priority = excluded.priority,
                due_date = excluded.due_date,
                updated_at = excluded.updated_at,
                deleted_at = NULL",
        )
        .bind(&task.id)
        .bind(ws)
        .bind(&task.title)
        .bind(&task.daily_note)
        .bind(&task.status)
        .bind(&task.priority)
        .bind(&task.due_date)
        .bind(if task.created_at.is_empty() { &now } else { &task.created_at })
        .bind(if task.updated_at.is_empty() { &now } else { &task.updated_at })
        .execute(&mut *tx)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        count_tasks += 1;
    }

    let mut count_schedules = 0usize;
    for sched in &data.schedules {
        let ws = if sched.workspace_id.is_empty() {
            "default-personal"
        } else {
            &sched.workspace_id
        };
        sqlx::query(
            "INSERT INTO schedules (id, workspace_id, title, description, category, location, event_date, start_time, end_time, is_all_day, is_completed, created_at, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                description = excluded.description,
                category = excluded.category,
                location = excluded.location,
                event_date = excluded.event_date,
                start_time = excluded.start_time,
                end_time = excluded.end_time,
                is_all_day = excluded.is_all_day,
                is_completed = excluded.is_completed,
                updated_at = excluded.updated_at,
                deleted_at = NULL",
        )
        .bind(&sched.id)
        .bind(ws)
        .bind(&sched.title)
        .bind(&sched.description)
        .bind(&sched.category)
        .bind(&sched.location)
        .bind(&sched.event_date)
        .bind(&sched.start_time)
        .bind(&sched.end_time)
        .bind(sched.is_all_day)
        .bind(sched.is_completed)
        .bind(if sched.created_at.is_empty() { &now } else { &sched.created_at })
        .bind(if sched.updated_at.is_empty() { &now } else { &sched.updated_at })
        .execute(&mut *tx)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        count_schedules += 1;
    }

    let mut count_anime = 0usize;
    for file in &data.anime_files {
        sqlx::query(
            "INSERT INTO anime_files (id, source, telegram_message_id, telegram_file_id,
                    file_name_asli, anime_title, season, episode, file_type, file_size,
                    thumbnail_path, uploaded_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT DO UPDATE SET
                source = excluded.source,
                telegram_message_id = excluded.telegram_message_id,
                telegram_file_id = excluded.telegram_file_id,
                file_name_asli = excluded.file_name_asli,
                anime_title = excluded.anime_title,
                season = excluded.season,
                episode = excluded.episode,
                file_type = excluded.file_type,
                file_size = excluded.file_size,
                thumbnail_path = excluded.thumbnail_path,
                uploaded_at = excluded.uploaded_at",
        )
        .bind(&file.id)
        .bind(&file.source)
        .bind(file.telegram_message_id)
        .bind(&file.telegram_file_id)
        .bind(&file.file_name_asli)
        .bind(&file.anime_title)
        .bind(file.season)
        .bind(file.episode)
        .bind(&file.file_type)
        .bind(file.file_size)
        .bind(&file.thumbnail_path)
        .bind(&file.uploaded_at)
        .execute(&mut *tx)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
        count_anime += 1;
    }

    tx.commit()
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(ImportSummary {
        mode,
        tasks: count_tasks,
        schedules: count_schedules,
        finance_accounts: count_accounts,
        finance_transactions: count_tx,
        anime_files: count_anime,
    }))
}

fn resolve_download_dir() -> PathBuf {
    #[cfg(target_os = "android")]
    {
        let public_dl = PathBuf::from("/storage/emulated/0/Download");
        if public_dl.exists() || std::fs::create_dir_all(&public_dl).is_ok() {
            return public_dl;
        }
        return PathBuf::from("/sdcard/Download");
    }

    #[cfg(not(target_os = "android"))]
    {
        if let Ok(xdg_dl) = std::env::var("XDG_DOWNLOAD_DIR") {
            let p = PathBuf::from(xdg_dl);
            if !p.as_os_str().is_empty() {
                return p;
            }
        }
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home).join("Downloads");
        }
        if let Ok(userprofile) = std::env::var("USERPROFILE") {
            return PathBuf::from(userprofile).join("Downloads");
        }
        std::env::temp_dir()
    }
}

fn sanitize_filename(raw: &str) -> String {
    let base = std::path::Path::new(raw)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("daily-tracker-backup.json");
    let cleaned: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if cleaned.is_empty() {
        "daily-tracker-backup.json".to_string()
    } else if !cleaned.ends_with(".json") {
        format!("{cleaned}.json")
    } else {
        cleaned
    }
}

async fn save_backup_file(
    Json(req): Json<SaveBackupFileRequest>,
) -> Result<Json<SaveBackupFileResponse>, (StatusCode, String)> {
    let filename = sanitize_filename(&req.filename);
    let dir = resolve_download_dir();

    if let Err(e) = std::fs::create_dir_all(&dir) {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Gagal menyiapkan folder Download ({}): {e}", dir.display()),
        ));
    }

    let full_path = dir.join(&filename);
    if let Err(e) = std::fs::write(&full_path, req.content.as_bytes()) {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            format!(
                "Gagal menulis file backup ke {}: {e}. Pastikan izin penyimpanan/file diizinkan.",
                full_path.display()
            ),
        ));
    }

    Ok(Json(SaveBackupFileResponse {
        path: full_path.to_string_lossy().to_string(),
        filename,
    }))
}

async fn list_backup_files() -> Result<Json<Vec<BackupFileEntry>>, (StatusCode, String)> {
    let dir = resolve_download_dir();
    let mut entries = Vec::new();

    if let Ok(read_dir) = std::fs::read_dir(&dir) {
        for entry in read_dir.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            if !name.to_lowercase().ends_with(".json") {
                continue;
            }
            let meta = entry.metadata().ok();
            let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let modified_ts = meta
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);

            entries.push(BackupFileEntry {
                filename: name.to_string(),
                path: path.to_string_lossy().to_string(),
                size_bytes,
                modified_ts,
            });
        }
    }

    entries.sort_by(|a, b| b.modified_ts.cmp(&a.modified_ts));
    Ok(Json(entries))
}

async fn read_backup_file(
    Json(req): Json<ReadBackupFileRequest>,
) -> Result<Json<ReadBackupFileResponse>, (StatusCode, String)> {
    let dir = resolve_download_dir();
    let filename = sanitize_filename(&req.path);
    let candidate = PathBuf::from(&req.path);

    let target = if candidate.is_absolute() && candidate.starts_with(&dir) {
        candidate
    } else {
        dir.join(&filename)
    };

    let content = std::fs::read_to_string(&target).map_err(|e| {
        (
            StatusCode::BAD_REQUEST,
            format!("Gagal membaca file {}: {e}", target.display()),
        )
    })?;

    Ok(Json(ReadBackupFileResponse {
        path: target.to_string_lossy().to_string(),
        filename,
        content,
    }))
}
