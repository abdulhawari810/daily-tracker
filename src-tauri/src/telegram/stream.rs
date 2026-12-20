//! HTTP server lokal untuk streaming video Telegram dengan dukungan
//! HTTP Range Request (206 Partial Content) dan cache chunk di disk.
//!
//! WebView memutar `http://127.0.0.1:<port>/stream/<message_id>`; setiap
//! permintaan Range diterjemahkan menjadi unduhan chunk 512 KB dari Telegram
//! yang disimpan ke cache agar seek/putar ulang tidak mengunduh ulang.

use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use axum::{
    Router,
    body::Body,
    extract::{Path as AxumPath, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::Response,
    routing::get,
};
use futures_util::stream;
use grammers_client::{Client, media::Media, session::types::PeerRef};
use tokio::sync::Mutex;

use super::{CachedMedia, TgInner};

/// Sama dengan MAX_CHUNK_SIZE default grammers.
const CHUNK_SIZE: u64 = 512 * 1024;
/// Batas total cache video di disk (2 GB); yang tertua dibuang lebih dulu.
const MAX_CACHE_BYTES: u64 = 2 * 1024 * 1024 * 1024;

#[derive(Clone)]
pub struct StreamContext {
    pub(super) inner: Arc<Mutex<TgInner>>,
    pub(super) cache_dir: PathBuf,
    pub(super) download_lock: Arc<Mutex<()>>,
    pub(super) write_count: Arc<AtomicU64>,
}

/// Buang chunk tertua jika total cache melebihi batas (LRU kasar berbasis mtime).
fn enforce_cache_limit(cache_dir: &Path, max_bytes: u64) {
    let mut entries: Vec<(PathBuf, u64, std::time::SystemTime)> = Vec::new();
    let mut total = 0u64;

    let Ok(dirs) = std::fs::read_dir(cache_dir) else {
        return;
    };
    for dir in dirs.flatten() {
        let dir_path = dir.path();
        if !dir_path.is_dir() {
            continue;
        }
        let Ok(files) = std::fs::read_dir(&dir_path) else {
            continue;
        };
        for file in files.flatten() {
            let path = file.path();
            let Ok(meta) = file.metadata() else {
                continue;
            };
            if !meta.is_file() {
                continue;
            }
            total += meta.len();
            entries.push((
                path,
                meta.len(),
                meta.modified().unwrap_or(std::time::UNIX_EPOCH),
            ));
        }
    }

    if total <= max_bytes {
        return;
    }

    entries.sort_by_key(|(_, _, modified)| *modified);
    let target = max_bytes * 8 / 10;
    for (path, len, _) in entries {
        if total <= target {
            break;
        }
        if std::fs::remove_file(&path).is_ok() {
            total = total.saturating_sub(len);
            if let Some(parent) = path.parent() {
                let _ = std::fs::remove_dir(parent);
            }
        }
    }
}

pub fn router(ctx: StreamContext) -> Router {
    Router::new()
        .route("/stream/:source/:message_id", get(stream_video))
        .with_state(ctx)
}

struct ChunkCursor {
    ctx: StreamContext,
    client: Client,
    media: Media,
    cache_key: String,
    first_chunk: u64,
    last_chunk: u64,
    next_chunk: u64,
    start: u64,
    end: u64,
}

/// Parse header `Range` untuk satu range saja. `end` inklusif.
fn parse_range(
    header: Option<&HeaderValue>,
    size: u64,
) -> Result<Option<(u64, u64)>, ()> {
    let Some(value) = header else {
        return Ok(None);
    };
    let value = value.to_str().map_err(|_| ())?;
    let Some(spec) = value.strip_prefix("bytes=") else {
        return Ok(None);
    };
    let first = spec.split(',').next().ok_or(())?.trim();
    let (start_part, end_part) = first.split_once('-').ok_or(())?;

    let (start, end) = if start_part.is_empty() {
        // bytes=-N → N byte terakhir
        let suffix: u64 = end_part.parse().map_err(|_| ())?;
        if suffix == 0 {
            return Err(());
        }
        (size.saturating_sub(suffix), size.saturating_sub(1))
    } else {
        let start: u64 = start_part.parse().map_err(|_| ())?;
        let end = if end_part.is_empty() {
            size.saturating_sub(1)
        } else {
            end_part.parse::<u64>().map_err(|_| ())?.min(size.saturating_sub(1))
        };
        (start, end)
    };

    if start > end || start >= size {
        return Err(());
    }
    Ok(Some((start, end)))
}

/// Kembalikan isi chunk dari cache, atau unduh dari Telegram lalu simpan.
async fn ensure_chunk(
    ctx: &StreamContext,
    client: &Client,
    media: &Media,
    cache_key: &str,
    index: u64,
) -> Result<Vec<u8>, String> {
    let dir = ctx.cache_dir.join(cache_key);
    let path = dir.join(format!("chunk-{index:05}.bin"));
    if let Ok(bytes) = tokio::fs::read(&path).await {
        return Ok(bytes);
    }

    // Satu unduhan Telegram pada satu waktu agar tidak berebut koneksi.
    let _guard = ctx.download_lock.lock().await;
    if let Ok(bytes) = tokio::fs::read(&path).await {
        return Ok(bytes);
    }

    let skip: i32 = index
        .try_into()
        .map_err(|_| "Offset chunk di luar jangkauan".to_string())?;
    let mut iter = client.iter_download(media).skip_chunks(skip);
    let chunk = iter
        .next()
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Telegram mengembalikan data kosong".to_string())?;

    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| e.to_string())?;
    let tmp = path.with_extension("tmp");
    tokio::fs::write(&tmp, &chunk)
        .await
        .map_err(|e| e.to_string())?;
    // Rename atomik: file cache hanya muncul setelah lengkap.
    tokio::fs::rename(&tmp, &path)
        .await
        .map_err(|e| e.to_string())?;

    // Bersihkan cache berkala (kira-kira tiap 20 MB chunk baru).
    let count = ctx.write_count.fetch_add(1, Ordering::Relaxed);
    if count % 40 == 0 {
        enforce_cache_limit(&ctx.cache_dir, MAX_CACHE_BYTES);
    }

    Ok(chunk)
}

async fn fetch_media(
    client: &Client,
    message_id: i32,
    peer: PeerRef,
) -> Result<CachedMedia, (StatusCode, String)> {
    let mut messages = client
        .get_messages_by_id(peer, &[message_id])
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Gagal mengambil metadata video: {e}"),
            )
        })?;

    let message = match messages.pop().flatten() {
        Some(message) => message,
        None => {
            // Fallback: sebagian pesan bisa mengembalikan MessageEmpty,
            // jadi dicari manual dengan scan di sekitar id-nya.
            eprintln!(
                "[telegram-stream] id {message_id}: getMessages kosong, mencoba scan..."
            );
            let mut iter = client
                .iter_messages(peer)
                .offset_id(message_id.saturating_add(1))
                .limit(20);
            let mut found = None;
            while let Some(candidate) = iter.next().await.map_err(|e| {
                (StatusCode::BAD_GATEWAY, format!("Scan pesan gagal: {e}"))
            })? {
                if candidate.id() == message_id {
                    found = Some(candidate);
                    break;
                }
                if candidate.id() < message_id {
                    break;
                }
            }
            found.ok_or_else(|| {
                (
                    StatusCode::NOT_FOUND,
                    format!("Video {message_id} tidak ditemukan di Telegram"),
                )
            })?
        }
    };

    let Some(media) = message.media() else {
        return Err((StatusCode::NOT_FOUND, "Pesan bukan media".to_string()));
    };
    let Media::Document(document) = &media else {
        return Err((
            StatusCode::NOT_FOUND,
            "Media bukan dokumen video".to_string(),
        ));
    };

    let size = document.size().unwrap_or(0) as u64;
    if size == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            "Ukuran file tidak diketahui".to_string(),
        ));
    }
    let mime = document
        .mime_type()
        .unwrap_or("application/octet-stream")
        .to_string();

    Ok(CachedMedia { media, size, mime })
}

async fn stream_video(
    State(ctx): State<StreamContext>,
    AxumPath((source, message_id)): AxumPath<(String, i32)>,
    headers: HeaderMap,
) -> Result<Response, (StatusCode, String)> {
    let client = {
        let inner = ctx.inner.lock().await;
        inner.client.clone().ok_or_else(|| {
            (
                StatusCode::SERVICE_UNAVAILABLE,
                "Belum terhubung ke Telegram".to_string(),
            )
        })?
    };

    let source = super::normalize_source(Some(&source));
    let cache_key = super::cache_name(&source, message_id);
    let peer = {
        let mut inner = ctx.inner.lock().await;
        super::source_peer(&client, &mut inner, &source)
            .await
            .map_err(|e| (StatusCode::SERVICE_UNAVAILABLE, e))?
    };

    // Utamakan media dari hasil listing; fallback ke Telegram bila belum ada.
    let (media, size, mime) = {
        let cached = {
            let inner = ctx.inner.lock().await;
            inner
                .media_cache
                .get(&super::media_key(&source, message_id))
                .cloned()
        };
        match cached {
            Some(entry) => (entry.media, entry.size, entry.mime),
            None => {
                let entry = fetch_media(&client, message_id, peer).await?;
                let mut inner = ctx.inner.lock().await;
                inner
                    .media_cache
                    .insert(super::media_key(&source, message_id), entry.clone());
                (entry.media, entry.size, entry.mime)
            }
        }
    };

    let range = parse_range(headers.get(header::RANGE), size).map_err(|_| {
        (
            StatusCode::RANGE_NOT_SATISFIABLE,
            format!("Range tidak valid untuk ukuran {size} byte"),
        )
    })?;

    let (status, start, end) = match range {
        Some((start, end)) => (StatusCode::PARTIAL_CONTENT, start, end),
        None => (StatusCode::OK, 0, size - 1),
    };
    let length = end - start + 1;

    let first_chunk = start / CHUNK_SIZE;
    let last_chunk = end / CHUNK_SIZE;

    let cursor = ChunkCursor {
        ctx: ctx.clone(),
        client,
        media,
        cache_key,
        first_chunk,
        last_chunk,
        next_chunk: first_chunk,
        start,
        end,
    };

    let body_stream = stream::try_unfold(cursor, |mut cur| async move {
        if cur.next_chunk > cur.last_chunk {
            return Ok::<Option<(Vec<u8>, ChunkCursor)>, std::io::Error>(None);
        }
        let index = cur.next_chunk;
        cur.next_chunk += 1;

        let bytes = ensure_chunk(&cur.ctx, &cur.client, &cur.media, &cur.cache_key, index)
            .await
            .map_err(std::io::Error::other)?;

        let from = if index == cur.first_chunk {
            (cur.start % CHUNK_SIZE) as usize
        } else {
            0
        };
        let to = if index == cur.last_chunk {
            ((cur.end % CHUNK_SIZE) as usize + 1).min(bytes.len())
        } else {
            bytes.len()
        };
        let slice = bytes.get(from..to).unwrap_or_default().to_vec();

        Ok(Some((slice, cur)))
    });

    let mut response = Response::new(Body::from_stream(body_stream));
    *response.status_mut() = status;

    let out = response.headers_mut();
    out.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_str(&mime)
            .unwrap_or(HeaderValue::from_static("application/octet-stream")),
    );
    out.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
    out.insert(
        header::CONTENT_LENGTH,
        HeaderValue::from_str(&length.to_string()).unwrap(),
    );
    out.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    if status == StatusCode::PARTIAL_CONTENT {
        out.insert(
            header::CONTENT_RANGE,
            HeaderValue::from_str(&format!("bytes {start}-{end}/{size}")).unwrap(),
        );
    }

    Ok(response)
}
