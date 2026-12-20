use axum::{
    Json, Router,
    body::Body,
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::{get, post},
};
use chrono::Utc;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    net::{SocketAddr, UdpSocket},
    path::PathBuf,
    sync::Arc,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager};
use tokio::{io::AsyncWriteExt, sync::RwLock};
use tower_http::cors::{Any, CorsLayer};
use uuid::Uuid;

const DISCOVERY_PORT: u16 = 45678;
const BEACON_INTERVAL_MS: u64 = 2500;
const PEER_TTL_SECS: u64 = 10;
// Peer offline tetap ditampilkan sebentar agar transisi online→offline terlihat,
// lalu dibersihkan supaya tidak menumpuk jadi riwayat.
const PEER_RETENTION_SECS: i64 = 300;
// Batas waktu user memutuskan terima/tolak file masuk.
const INCOMING_TIMEOUT_SECS: u64 = 120;

/// Kumpulkan alamat broadcast IPv4 per-interface (mis. 192.168.1.255).
///
/// Broadcast terbatas `255.255.255.255` sering dibuang oleh driver Wi-Fi
/// Android / router, sedangkan broadcast per-subnet jauh lebih andal dan
/// otomatis keluar lewat interface yang benar (Wi-Fi, bukan VPN/docker).
#[cfg(unix)]
fn local_broadcast_addrs() -> Vec<std::net::Ipv4Addr> {
    use std::net::Ipv4Addr;

    let mut result: Vec<Ipv4Addr> = Vec::new();
    unsafe {
        let mut ifap: *mut libc::ifaddrs = std::ptr::null_mut();
        if libc::getifaddrs(&mut ifap) != 0 {
            return result;
        }

        let mut cursor = ifap;
        while !cursor.is_null() {
            let ifa = &*cursor;
            let addr = ifa.ifa_addr;
            let netmask = ifa.ifa_netmask;
            let has_broadcast = (ifa.ifa_flags & libc::IFF_BROADCAST as libc::c_uint) != 0;

            if has_broadcast && !addr.is_null() && !netmask.is_null() {
                let family = (*addr).sa_family as libc::c_int;
                if family == libc::AF_INET {
                    let sin = &*(addr as *const libc::sockaddr_in);
                    let mask_sin = &*(netmask as *const libc::sockaddr_in);
                    let ip = u32::from_be(sin.sin_addr.s_addr);
                    let mask = u32::from_be(mask_sin.sin_addr.s_addr);
                    if ip != 0 && mask != 0 {
                        let bcast = Ipv4Addr::from(ip | !mask);
                        if !result.contains(&bcast) {
                            result.push(bcast);
                        }
                    }
                }
            }

            cursor = ifa.ifa_next;
        }

        libc::freeifaddrs(ifap);
    }
    result
}

#[cfg(not(unix))]
fn local_broadcast_addrs() -> Vec<std::net::Ipv4Addr> {
    Vec::new()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceInfo {
    pub device_id: String,
    pub device_name: String,
    pub os: String,
    pub http_port: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeerDevice {
    pub device_id: String,
    pub device_name: String,
    pub os: String,
    pub ip: String,
    pub http_port: u16,
    pub last_seen_ms: i64,
    #[serde(default)]
    pub online: bool,
    #[serde(skip)]
    pub seen_at: Option<Instant>,
}

/// Snapshot peer dengan status online dihitung dari TTL.
/// Peer lama tetap disimpan agar bisa ditampilkan sebagai offline.
pub fn snapshot_peers(map: &HashMap<String, PeerDevice>) -> Vec<PeerDevice> {
    let mut peers: Vec<PeerDevice> = map
        .values()
        .cloned()
        .map(|mut peer| {
            peer.online = peer
                .seen_at
                .map(|seen| seen.elapsed() < Duration::from_secs(PEER_TTL_SECS))
                .unwrap_or(false);
            peer
        })
        .collect();
    peers.sort_by(|a, b| {
        b.online
            .cmp(&a.online)
            .then_with(|| b.last_seen_ms.cmp(&a.last_seen_ms))
    });
    peers
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReceivedItem {
    pub id: String,
    pub kind: String, // "text" | "file"
    pub sender_name: String,
    pub text: Option<String>,
    pub file_name: Option<String>,
    pub file_path: Option<String>,
    pub file_size: Option<u64>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransferProgress {
    pub id: String,
    pub direction: String, // "send" | "receive"
    pub file_name: String,
    pub transferred: u64,
    pub total: u64,
    pub percent: u8,
    pub done: bool,
}

/// Permintaan file masuk yang menunggu keputusan user (terima/tolak).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncomingRequest {
    pub id: String,
    pub file_name: String,
    pub file_size: u64,
    pub sender_name: String,
}

#[derive(Debug, Deserialize)]
struct SendTextPayload {
    sender_name: String,
    text: String,
}

#[derive(Clone)]
pub struct LocalShareState {
    pub self_info: DeviceInfo,
    pub download_dir: PathBuf,
    pub peers: Arc<RwLock<HashMap<String, PeerDevice>>>,
    pub received: Arc<RwLock<Vec<ReceivedItem>>>,
    pub pending_incoming:
        Arc<tokio::sync::Mutex<HashMap<String, tokio::sync::oneshot::Sender<bool>>>>,
    pub app: AppHandle,
}

fn current_os_label() -> &'static str {
    if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

#[cfg(target_os = "android")]
fn read_android_prop(key: &str) -> Option<String> {
    let out = std::process::Command::new("getprop")
        .arg(key)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let val = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if val.is_empty() { None } else { Some(val) }
}

#[cfg(target_os = "android")]
fn detect_device_name() -> String {
    let brand = read_android_prop("ro.product.brand")
        .or_else(|| read_android_prop("ro.product.manufacturer"))
        .unwrap_or_default();
    let model = read_android_prop("ro.product.marketname")
        .or_else(|| read_android_prop("ro.product.model"))
        .unwrap_or_default();

    let combined = match (brand.is_empty(), model.is_empty()) {
        (false, false) => {
            if model.to_lowercase().starts_with(&brand.to_lowercase()) {
                model
            } else {
                format!("{brand} {model}")
            }
        }
        (false, true) => brand,
        (true, false) => model,
        (true, true) => String::new(),
    };

    if combined.is_empty() {
        format!("DailyTracker-{}", current_os_label())
    } else {
        combined
    }
}

#[cfg(not(target_os = "android"))]
fn detect_device_name() -> String {
    std::env::var("HOSTNAME")
        .or_else(|_| std::env::var("COMPUTERNAME"))
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("DailyTracker-{}", current_os_label()))
}

fn sanitize_filename(raw: &str) -> String {
    let base = raw.rsplit(['/', '\\']).next().unwrap_or("file.bin").trim();
    if base.is_empty() {
        "file.bin".to_string()
    } else {
        base.chars()
            .map(|c| match c {
                '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
                _ => c,
            })
            .collect()
    }
}

/// ID perangkat yang stabil antar-restart, supaya perangkat yang sama tidak
/// muncul berkali-kali sebagai entri baru di daftar peer.
fn load_or_create_device_id(app: &AppHandle) -> String {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir());
    let path = dir.join("local-share-device-id.txt");

    if let Ok(existing) = std::fs::read_to_string(&path) {
        let id = existing.trim().to_string();
        if !id.is_empty() {
            return id;
        }
    }

    let id = Uuid::now_v7().to_string();
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(&path, &id);
    id
}

pub fn init_state(app: AppHandle, download_dir: PathBuf, http_port: u16) -> LocalShareState {
    let _ = std::fs::create_dir_all(&download_dir);
    LocalShareState {
        self_info: DeviceInfo {
            device_id: load_or_create_device_id(&app),
            device_name: detect_device_name(),
            os: current_os_label().to_string(),
            http_port,
        },
        download_dir,
        peers: Arc::new(RwLock::new(HashMap::new())),
        received: Arc::new(RwLock::new(Vec::new())),
        pending_incoming: Arc::new(tokio::sync::Mutex::new(HashMap::new())),
        app,
    }
}

async fn ping_handler(State(state): State<LocalShareState>) -> Json<DeviceInfo> {
    Json(state.self_info.clone())
}

async fn send_text_handler(
    State(state): State<LocalShareState>,
    Json(payload): Json<SendTextPayload>,
) -> (StatusCode, Json<serde_json::Value>) {
    let item = ReceivedItem {
        id: Uuid::now_v7().to_string(),
        kind: "text".to_string(),
        sender_name: payload.sender_name,
        text: Some(payload.text),
        file_name: None,
        file_path: None,
        file_size: None,
        created_at: Utc::now().to_rfc3339(),
    };

    {
        let mut list = state.received.write().await;
        list.insert(0, item.clone());
        list.truncate(100);
    }

    let _ = state.app.emit("local-share://item-received", &item);
    (
        StatusCode::OK,
        Json(serde_json::json!({ "ok": true, "id": item.id })),
    )
}

async fn upload_handler(
    State(state): State<LocalShareState>,
    headers: HeaderMap,
    body: Body,
) -> (StatusCode, Json<serde_json::Value>) {
    let raw_name = headers
        .get("x-file-name")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("file.bin");
    let sender_name = headers
        .get("x-sender-name")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("Perangkat Lain")
        .to_string();
    let total_size = headers
        .get("x-file-size")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);

    let safe_name = sanitize_filename(raw_name);
    let transfer_id = Uuid::now_v7().to_string();

    // Minta konfirmasi ke pengguna sebelum file disimpan ke disk.
    let (decision_tx, decision_rx) = tokio::sync::oneshot::channel::<bool>();
    {
        let mut pending = state.pending_incoming.lock().await;
        pending.insert(transfer_id.clone(), decision_tx);
    }

    let _ = state.app.emit(
        "local-share://incoming-request",
        IncomingRequest {
            id: transfer_id.clone(),
            file_name: safe_name.clone(),
            file_size: total_size,
            sender_name: sender_name.clone(),
        },
    );

    let accepted = matches!(
        tokio::time::timeout(
            Duration::from_secs(INCOMING_TIMEOUT_SECS),
            decision_rx,
        )
        .await,
        Ok(Ok(true))
    );

    state.pending_incoming.lock().await.remove(&transfer_id);

    if !accepted {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "ok": false,
                "error": "Pengiriman ditolak atau waktu konfirmasi habis."
            })),
        );
    }

    let mut dest_path = state.download_dir.join(&safe_name);
    if dest_path.exists() {
        let stem = Uuid::now_v7().to_string()[..8].to_string();
        dest_path = state.download_dir.join(format!("{stem}_{safe_name}"));
    }

    let mut file = match tokio::fs::File::create(&dest_path).await {
        Ok(f) => f,
        Err(e) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "ok": false, "error": e.to_string() })),
            );
        }
    };

    let mut stream = body.into_data_stream();
    let mut transferred: u64 = 0;
    let mut last_percent: u8 = 0;

    while let Some(chunk) = stream.next().await {
        match chunk {
            Ok(bytes) => {
                if let Err(e) = file.write_all(&bytes).await {
                    let _ = tokio::fs::remove_file(&dest_path).await;
                    return (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        Json(serde_json::json!({ "ok": false, "error": e.to_string() })),
                    );
                }
                transferred += bytes.len() as u64;
                let percent = if total_size > 0 {
                    ((transferred as f64 / total_size as f64) * 100.0).min(100.0) as u8
                } else {
                    0
                };
                if percent != last_percent {
                    last_percent = percent;
                    let _ = state.app.emit(
                        "local-share://progress",
                        TransferProgress {
                            id: transfer_id.clone(),
                            direction: "receive".to_string(),
                            file_name: safe_name.clone(),
                            transferred,
                            total: total_size,
                            percent,
                            done: false,
                        },
                    );
                }
            }
            Err(e) => {
                let _ = tokio::fs::remove_file(&dest_path).await;
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({ "ok": false, "error": e.to_string() })),
                );
            }
        }
    }

    let _ = file.flush().await;
    let _ = state.app.emit(
        "local-share://progress",
        TransferProgress {
            id: transfer_id.clone(),
            direction: "receive".to_string(),
            file_name: safe_name.clone(),
            transferred,
            total: transferred.max(total_size),
            percent: 100,
            done: true,
        },
    );

    let item = ReceivedItem {
        id: transfer_id,
        kind: "file".to_string(),
        sender_name,
        text: None,
        file_name: Some(safe_name),
        file_path: Some(dest_path.to_string_lossy().to_string()),
        file_size: Some(transferred),
        created_at: Utc::now().to_rfc3339(),
    };

    {
        let mut list = state.received.write().await;
        list.insert(0, item.clone());
        list.truncate(100);
    }

    let _ = state.app.emit("local-share://item-received", &item);
    (
        StatusCode::OK,
        Json(serde_json::json!({
            "ok": true,
            "id": item.id,
            "path": item.file_path,
            "size": transferred
        })),
    )
}

pub async fn start_http_server(listener: tokio::net::TcpListener, state: LocalShareState) {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let router = Router::new()
        .route("/ping", get(ping_handler))
        .route("/send-text", post(send_text_handler))
        .route("/upload", post(upload_handler))
        .layer(cors)
        .with_state(state);

    axum::serve(listener, router)
        .await
        .expect("Gagal menjalankan Local Share HTTP server");
}

pub fn start_udp_discovery(state: LocalShareState) {
    // Task 1: Listener beacon dari perangkat lain
    let recv_state = state.clone();
    std::thread::spawn(move || {
        let socket = match UdpSocket::bind(format!("0.0.0.0:{DISCOVERY_PORT}")) {
            Ok(s) => s,
            Err(e) => {
                eprintln!("[local-share] gagal bind UDP {DISCOVERY_PORT}: {e}");
                return;
            }
        };
        let _ = socket.set_read_timeout(Some(Duration::from_secs(2)));
        let mut buf = [0u8; 2048];
        let mut last_snapshot = String::new();

        loop {
            let mut incoming_peer: Option<PeerDevice> = None;

            if let Ok((len, src)) = socket.recv_from(&mut buf) {
                if let Ok(info) = serde_json::from_slice::<DeviceInfo>(&buf[..len]) {
                    if info.device_id != recv_state.self_info.device_id {
                        incoming_peer = Some(PeerDevice {
                            device_id: info.device_id.clone(),
                            device_name: info.device_name,
                            os: info.os,
                            ip: src.ip().to_string(),
                            http_port: info.http_port,
                            last_seen_ms: Utc::now().timestamp_millis(),
                            online: true,
                            seen_at: Some(Instant::now()),
                        });
                    }
                }
            }

            // Satu kartu per perangkat: buang entri yang sudah lama tidak terlihat
            // (bukan riwayat) dan gabungkan entri lama dengan identitas yang sama.
            let snapshot = {
                let mut map = tauri::async_runtime::block_on(recv_state.peers.write());
                let now_ms = Utc::now().timestamp_millis();
                map.retain(|_, peer| now_ms - peer.last_seen_ms < PEER_RETENTION_SECS * 1000);
                if let Some(peer) = incoming_peer {
                    map.retain(|_, existing| {
                        !(existing.device_name == peer.device_name && existing.ip == peer.ip)
                    });
                    map.insert(peer.device_id.clone(), peer);
                }
                snapshot_peers(&map)
            };

            let json = serde_json::to_string(&snapshot).unwrap_or_default();
            if json != last_snapshot {
                last_snapshot = json;
                let _ = recv_state
                    .app
                    .emit("local-share://peers-updated", snapshot);
            }
        }
    });

    // Task 2: Broadcaster beacon perangkat ini
    let send_state = state;
    std::thread::spawn(move || {
        let socket = match UdpSocket::bind("0.0.0.0:0") {
            Ok(s) => s,
            Err(e) => {
                eprintln!("[local-share] gagal membuat socket beacon: {e}");
                return;
            }
        };
        let _ = socket.set_broadcast(true);
        let payload = serde_json::to_vec(&send_state.self_info).unwrap_or_default();

        loop {
            // Dihitung ulang tiap interval agar ikut perubahan jaringan
            // (pindah Wi-Fi, reconnect, dsb).
            let mut targets: Vec<SocketAddr> = local_broadcast_addrs()
                .into_iter()
                .map(|ip| SocketAddr::from((ip, DISCOVERY_PORT)))
                .collect();
            if targets.is_empty() {
                // Fallback bila enumerasi interface tidak tersedia.
                targets.push(SocketAddr::from((
                    std::net::Ipv4Addr::BROADCAST,
                    DISCOVERY_PORT,
                )));
            }

            for target in targets {
                let _ = socket.send_to(&payload, target);
            }
            std::thread::sleep(Duration::from_millis(BEACON_INTERVAL_MS));
        }
    });
}
