//! Integrasi Telegram (grammers / MTProto) untuk halaman Anime.
//!
//! Login sebagai user account milik sendiri, sesi disimpan di file JSON lokal,
//! lalu daftar video & thumbnail diambil dari "Saved Messages".

mod session;
mod stream;

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Arc,
};

use base64::{Engine as _, engine::general_purpose::STANDARD};
use grammers_client::{
    Client, SenderPool, SignInError,
    client::{LoginToken, PasswordToken},
    media::Media,
    tl,
};
use serde::{Deserialize, Serialize};
use tauri::State;
use tokio::sync::Mutex;

use session::FileSession;

const SESSION_FILE: &str = "telegram-session.json";
const CONFIG_FILE: &str = "telegram-config.json";
const THUMBS_DIR: &str = "telegram-thumbs";
const MAX_THUMB_BYTES: usize = 64 * 1024;
const MAX_THUMB_DOWNLOAD: usize = 512 * 1024;
// Pratinjau foto memakai thumbnail terbesar yang tersedia.
const MAX_LARGE_THUMB_BYTES: usize = 2 * 1024 * 1024;
const MAX_LARGE_THUMB_DOWNLOAD: usize = 4 * 1024 * 1024;

pub use stream::StreamContext;

pub struct TelegramState {
    inner: Arc<Mutex<TgInner>>,
    app_dir: PathBuf,
    stream_port: u16,
    cache_dir: PathBuf,
}

#[derive(Default)]
struct TgInner {
    client: Option<Client>,
    login_token: Option<LoginToken>,
    password_token: Option<PasswordToken>,
    /// Media video yang sudah ditemukan saat listing, agar streaming tidak
    /// perlu mencari ulang pesan di Telegram.
    media_cache: HashMap<i32, CachedMedia>,
    /// Satu unduhan thumbnail pada satu waktu (mencegah flood limit Telegram).
    thumb_lock: Arc<Mutex<()>>,
}

#[derive(Clone)]
struct CachedMedia {
    media: Media,
    size: u64,
    mime: String,
}

#[derive(Default, Serialize, Deserialize)]
struct TgConfig {
    api_id: Option<i32>,
    api_hash: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TgStatus {
    has_config: bool,
    authorized: bool,
    /// setup | phone | code | password | none
    needs: String,
    first_name: Option<String>,
    last_name: Option<String>,
    username: Option<String>,
    password_hint: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TgMediaItem {
    message_id: i32,
    /// "photo" | "video" | "audio" | "document"
    kind: String,
    title: String,
    /// Caption asli pesan (dipakai untuk parsing hashtag folder).
    caption: Option<String>,
    file_name: Option<String>,
    mime_type: Option<String>,
    size: u64,
    duration: Option<f64>,
    date: i64,
    has_thumb: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TgMediaPage {
    items: Vec<TgMediaItem>,
    next_offset: Option<i32>,
}

fn kind_label(kind: &str) -> &'static str {
    match kind {
        "photo" => "Gambar",
        "video" => "Video",
        "audio" => "Audio",
        _ => "Dokumen",
    }
}

pub fn init(app_dir: PathBuf, stream_port: u16, cache_dir: PathBuf) -> TelegramState {
    TelegramState {
        inner: Arc::new(Mutex::new(TgInner::default())),
        app_dir,
        stream_port,
        cache_dir,
    }
}

/// Konteks untuk HTTP server streaming video (Range request + cache chunk).
pub fn stream_context(state: &TelegramState) -> StreamContext {
    StreamContext {
        inner: Arc::clone(&state.inner),
        cache_dir: state.cache_dir.clone(),
        download_lock: Arc::new(Mutex::new(())),
        write_count: Arc::new(std::sync::atomic::AtomicU64::new(0)),
    }
}

pub fn stream_router(ctx: StreamContext) -> axum::Router {
    stream::router(ctx)
}

fn read_config(app_dir: &Path) -> TgConfig {
    std::fs::read(app_dir.join(CONFIG_FILE))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn write_config(app_dir: &Path, config: &TgConfig) -> Result<(), String> {
    std::fs::create_dir_all(app_dir).map_err(|e| e.to_string())?;
    let json = serde_json::to_vec_pretty(config).map_err(|e| e.to_string())?;
    std::fs::write(app_dir.join(CONFIG_FILE), json).map_err(|e| e.to_string())
}

fn data_url(bytes: &[u8]) -> String {
    format!("data:image/jpeg;base64,{}", STANDARD.encode(bytes))
}

/// Buat koneksi Telegram sekali saja, lalu dipakai ulang selama aplikasi hidup.
async fn ensure_client(
    inner: &mut TgInner,
    app_dir: &Path,
    api_id: i32,
) -> Result<(), String> {
    if inner.client.is_some() {
        return Ok(());
    }

    let session = Arc::new(FileSession::open(app_dir.join(SESSION_FILE)));
    let pool = SenderPool::new(session, api_id);
    let SenderPool {
        runner,
        handle,
        updates,
    } = pool;
    let client = Client::new(handle);

    tauri::async_runtime::spawn(async move {
        runner.run().await;
    });
    // Updates harus tetap dikonsumsi agar channel internal tidak penuh.
    tauri::async_runtime::spawn(async move {
        let mut updates = updates;
        while updates.recv().await.is_some() {}
    });

    inner.client = Some(client);
    Ok(())
}

async fn status_of(inner: &mut TgInner, app_dir: &Path) -> Result<TgStatus, String> {
    let config = read_config(app_dir);
    let has_config = config.api_id.is_some() && config.api_hash.is_some();

    if has_config && inner.client.is_none() && app_dir.join(SESSION_FILE).exists() {
        ensure_client(inner, app_dir, config.api_id.unwrap()).await?;
    }

    let mut authorized = false;
    let mut first_name = None;
    let mut last_name = None;
    let mut username = None;

    if let Some(client) = &inner.client {
        authorized = client
            .is_authorized()
            .await
            .map_err(|e| format!("Gagal terhubung ke Telegram: {e}"))?;
        if authorized {
            if let Ok(me) = client.get_me().await {
                first_name = me.first_name().map(str::to_string);
                last_name = me.last_name().map(str::to_string);
                username = me.username().map(str::to_string);
            }
        }
    }

    let needs = if !has_config {
        "setup"
    } else if authorized {
        inner.login_token = None;
        inner.password_token = None;
        "none"
    } else if inner.password_token.is_some() {
        "password"
    } else if inner.login_token.is_some() {
        "code"
    } else {
        "phone"
    };

    Ok(TgStatus {
        has_config,
        authorized,
        needs: needs.to_string(),
        first_name,
        last_name,
        username,
        password_hint: inner
            .password_token
            .as_ref()
            .and_then(|token| token.hint().map(str::to_string)),
    })
}

#[tauri::command]
pub async fn tg_status(state: State<'_, TelegramState>) -> Result<TgStatus, String> {
    let mut inner = state.inner.lock().await;
    status_of(&mut inner, &state.app_dir).await
}

#[tauri::command]
pub async fn tg_save_config(
    state: State<'_, TelegramState>,
    api_id: i32,
    api_hash: String,
) -> Result<TgStatus, String> {
    let mut inner = state.inner.lock().await;
    if inner.client.is_some() {
        return Err("Logout dulu sebelum mengubah API ID / API Hash.".to_string());
    }
    if api_id <= 0 || api_hash.trim().is_empty() {
        return Err("API ID dan API Hash tidak boleh kosong.".to_string());
    }
    let config = TgConfig {
        api_id: Some(api_id),
        api_hash: Some(api_hash.trim().to_string()),
    };
    write_config(&state.app_dir, &config)?;
    status_of(&mut inner, &state.app_dir).await
}

#[tauri::command]
pub async fn tg_login_start(
    state: State<'_, TelegramState>,
    phone: String,
) -> Result<TgStatus, String> {
    let mut inner = state.inner.lock().await;
    let config = read_config(&state.app_dir);
    let api_id = config.api_id.ok_or("API ID belum diatur.")?;
    let api_hash = config.api_hash.ok_or("API Hash belum diatur.")?;

    ensure_client(&mut inner, &state.app_dir, api_id).await?;
    let client = inner.client.as_ref().unwrap().clone();

    if client.is_authorized().await.map_err(|e| e.to_string())? {
        return status_of(&mut inner, &state.app_dir).await;
    }

    let token = client
        .request_login_code(phone.trim(), &api_hash)
        .await
        .map_err(|e| format!("Gagal meminta kode login: {e}"))?;

    inner.login_token = Some(token);
    inner.password_token = None;
    status_of(&mut inner, &state.app_dir).await
}

#[tauri::command]
pub async fn tg_login_code(
    state: State<'_, TelegramState>,
    code: String,
) -> Result<TgStatus, String> {
    let mut inner = state.inner.lock().await;
    let client = inner
        .client
        .clone()
        .ok_or("Belum terhubung. Kirim nomor telepon dulu.")?;
    let token = inner
        .login_token
        .take()
        .ok_or("Tidak ada proses login yang aktif.")?;

    match client.sign_in(&token, code.trim()).await {
        Ok(_user) => {
            inner.password_token = None;
        }
        Err(SignInError::PasswordRequired(password_token)) => {
            inner.password_token = Some(password_token);
        }
        Err(SignInError::InvalidCode) => {
            inner.login_token = Some(token);
            return Err("Kode login salah atau sudah kedaluwarsa.".to_string());
        }
        Err(SignInError::SignUpRequired) => {
            return Err(
                "Akun ini belum terdaftar di Telegram. Buat akun dulu lewat aplikasi resmi."
                    .to_string(),
            );
        }
        Err(err) => return Err(err.to_string()),
    }

    status_of(&mut inner, &state.app_dir).await
}

#[tauri::command]
pub async fn tg_login_password(
    state: State<'_, TelegramState>,
    password: String,
) -> Result<TgStatus, String> {
    let mut inner = state.inner.lock().await;
    let client = inner
        .client
        .clone()
        .ok_or("Belum terhubung. Kirim nomor telepon dulu.")?;
    let token = inner
        .password_token
        .take()
        .ok_or("Tidak sedang menunggu password 2FA.")?;

    match client.check_password(token, password).await {
        Ok(_user) => {
            inner.login_token = None;
        }
        Err(SignInError::InvalidPassword(password_token)) => {
            inner.password_token = Some(password_token);
            return Err("Password 2FA salah.".to_string());
        }
        Err(err) => return Err(err.to_string()),
    }

    status_of(&mut inner, &state.app_dir).await
}

#[tauri::command]
pub async fn tg_logout(state: State<'_, TelegramState>) -> Result<(), String> {
    let mut inner = state.inner.lock().await;
    if let Some(client) = inner.client.take() {
        let _ = client.sign_out().await;
        client.disconnect();
    }
    inner.login_token = None;
    inner.password_token = None;

    let _ = std::fs::remove_file(state.app_dir.join(SESSION_FILE));
    let thumbs = state.app_dir.join(THUMBS_DIR);
    if let Ok(entries) = std::fs::read_dir(&thumbs) {
        for entry in entries.flatten() {
            let _ = std::fs::remove_file(entry.path());
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn tg_list_media(
    state: State<'_, TelegramState>,
    offset_id: Option<i32>,
    limit: Option<u32>,
) -> Result<TgMediaPage, String> {
    let client = {
        let inner = state.inner.lock().await;
        inner
            .client
            .clone()
            .ok_or("Belum terhubung ke Telegram. Login dulu.")?
    };

    let limit = limit.unwrap_or(50).clamp(1, 200) as usize;
    let mut messages = client
        .iter_messages(tl::types::InputPeerSelf {})
        .limit(limit);
    if let Some(offset) = offset_id.filter(|id| *id > 0) {
        messages = messages.offset_id(offset);
    }

    let mut items = Vec::new();
    let mut cache_entries = Vec::new();
    let mut last_id = None;
    let mut scanned = 0usize;

    while let Some(message) = messages.next().await.map_err(|e| e.to_string())? {
        scanned += 1;
        last_id = Some(message.id());

        if let Some(media) = message.media() {
            let caption = {
                let text = message.text().trim();
                if text.is_empty() {
                    None
                } else {
                    Some(text.to_string())
                }
            };

            let (kind, file_name, mime, duration, has_thumb) = match &media {
                Media::Photo(photo) => (
                    "photo",
                    None,
                    "image/jpeg".to_string(),
                    None,
                    !photo.thumbs().is_empty(),
                ),
                Media::Document(document) => {
                    let mime = document
                        .mime_type()
                        .unwrap_or("application/octet-stream")
                        .to_string();
                    let kind = if mime.starts_with("video/") {
                        "video"
                    } else if mime.starts_with("audio/") {
                        "audio"
                    } else {
                        "document"
                    };
                    (
                        kind,
                        document.name().map(str::to_string),
                        mime,
                        document.duration(),
                        !document.thumbs().is_empty(),
                    )
                }
                _ => continue,
            };

            let size = media.size().unwrap_or(0) as u64;
            let title = caption
                .clone()
                .or_else(|| file_name.clone())
                .unwrap_or_else(|| format!("{} #{}", kind_label(kind), message.id()));

            // Simpan agar HTTP streaming & thumbnail bisa memakai media ini langsung.
            cache_entries.push((
                message.id(),
                CachedMedia {
                    media,
                    size,
                    mime: mime.clone(),
                },
            ));

            items.push(TgMediaItem {
                message_id: message.id(),
                kind: kind.to_string(),
                title,
                caption,
                file_name,
                mime_type: Some(mime),
                size,
                duration,
                date: message.date().as_second(),
                has_thumb,
            });
        }
    }

    if !cache_entries.is_empty() {
        let mut inner = state.inner.lock().await;
        for (id, entry) in cache_entries {
            inner.media_cache.insert(id, entry);
        }
    }

    // Jika halaman ini belum penuh, berarti pesan sudah habis.
    let next_offset = if scanned >= limit { last_id } else { None };
    Ok(TgMediaPage { items, next_offset })
}

fn dir_size(path: &Path) -> u64 {
    let mut total = 0;
    if let Ok(entries) = std::fs::read_dir(path) {
        for entry in entries.flatten() {
            let entry_path = entry.path();
            if entry_path.is_dir() {
                total += dir_size(&entry_path);
            } else if let Ok(meta) = entry.metadata() {
                total += meta.len();
            }
        }
    }
    total
}

#[tauri::command]
pub async fn tg_video_cache_size(state: State<'_, TelegramState>) -> Result<u64, String> {
    Ok(dir_size(&state.cache_dir))
}

#[tauri::command]
pub async fn tg_clear_video_cache(state: State<'_, TelegramState>) -> Result<u64, String> {
    let freed = dir_size(&state.cache_dir);
    if let Ok(entries) = std::fs::read_dir(&state.cache_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let _ = std::fs::remove_dir_all(&path);
            } else {
                let _ = std::fs::remove_file(&path);
            }
        }
    }
    Ok(freed)
}

#[tauri::command]
pub fn tg_stream_url(state: State<'_, TelegramState>, message_id: i32) -> String {
    format!("http://127.0.0.1:{}/stream/{}", state.stream_port, message_id)
}

#[tauri::command]
pub async fn tg_thumbnail(
    state: State<'_, TelegramState>,
    message_id: i32,
    large: Option<bool>,
) -> Result<Option<String>, String> {
    let large = large.unwrap_or(false);
    let max_thumb_bytes = if large {
        MAX_LARGE_THUMB_BYTES
    } else {
        MAX_THUMB_BYTES
    };
    let max_download = if large {
        MAX_LARGE_THUMB_DOWNLOAD
    } else {
        MAX_THUMB_DOWNLOAD
    };

    let client = {
        let inner = state.inner.lock().await;
        inner
            .client
            .clone()
            .ok_or("Belum terhubung ke Telegram. Login dulu.")?
    };

    let thumbs_dir = state.app_dir.join(THUMBS_DIR);
    let cache_path =
        thumbs_dir.join(format!("{message_id}{}.jpg", if large { "-large" } else { "" }));
    if let Ok(bytes) = std::fs::read(&cache_path) {
        return Ok(Some(data_url(&bytes)));
    }

    // Pakai media yang sudah di-cache dari listing; fallback ke Telegram.
    let media = {
        let cached = {
            let inner = state.inner.lock().await;
            inner
                .media_cache
                .get(&message_id)
                .map(|entry| entry.media.clone())
        };
        match cached {
            Some(media) => Some(media),
            None => {
                let mut messages = client
                    .get_messages_by_id(tl::types::InputPeerSelf {}, &[message_id])
                    .await
                    .map_err(|e| e.to_string())?;
                messages
                    .pop()
                    .flatten()
                    .and_then(|message| message.media())
            }
        }
    };
    let Some(media) = media else {
        return Ok(None);
    };

    let mut candidates: Vec<_> = match &media {
        Media::Document(document) => document.thumbs(),
        Media::Photo(photo) => photo.thumbs(),
        _ => Vec::new(),
    }
    .into_iter()
    .filter(|thumb| thumb.size() > 0)
    .collect();
    candidates.sort_by_key(|thumb| thumb.size());

    // Utamakan yang tajam tapi tetap kecil; fallback ke yang paling kecil.
    let Some(thumb) = candidates
        .iter()
        .rev()
        .find(|thumb| thumb.size() <= max_thumb_bytes)
        .or_else(|| candidates.first())
    else {
        return Ok(None);
    };

    // Serialkan unduhan thumbnail agar tidak memicu flood limit.
    let thumb_lock = {
        let inner = state.inner.lock().await;
        inner.thumb_lock.clone()
    };
    let _guard = thumb_lock.lock().await;

    let mut iter = client.iter_download(thumb);
    let mut bytes = Vec::new();
    while let Some(chunk) =
        tokio::time::timeout(std::time::Duration::from_secs(25), iter.next())
            .await
            .map_err(|_| "Timeout mengunduh thumbnail dari Telegram".to_string())?
            .map_err(|e| e.to_string())?
    {
        bytes.extend_from_slice(&chunk);
        if bytes.len() > max_download {
            break;
        }
    }
    if bytes.is_empty() {
        return Ok(None);
    }

    let _ = std::fs::create_dir_all(&thumbs_dir);
    let _ = std::fs::write(&cache_path, &bytes);

    Ok(Some(data_url(&bytes)))
}
