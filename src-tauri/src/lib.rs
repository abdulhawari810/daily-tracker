mod db;
mod downloads;
mod local_share;
mod modules;
mod server;
mod telegram;

use local_share::{DeviceInfo, LocalShareState, PeerDevice, ReceivedItem};
use tauri::{Manager, State};

struct ServerPort(u16);

#[tauri::command]
fn get_api_port(state: State<ServerPort>) -> u16 {
    state.0
}

#[tauri::command]
fn get_share_info(state: State<LocalShareState>) -> DeviceInfo {
    state.self_info.clone()
}

#[tauri::command]
async fn get_discovered_peers(
    state: State<'_, LocalShareState>,
) -> Result<Vec<PeerDevice>, String> {
    let map = state.peers.read().await;
    Ok(local_share::snapshot_peers(&map))
}

#[tauri::command]
async fn get_received_items(
    state: State<'_, LocalShareState>,
) -> Result<Vec<ReceivedItem>, String> {
    let list = state.received.read().await;
    Ok(list.clone())
}

#[tauri::command]
async fn send_text_to_peer(
    state: State<'_, LocalShareState>,
    ip: String,
    port: u16,
    text: String,
) -> Result<(), String> {
    let url = format!("http://{ip}:{port}/send-text");
    let client = reqwest::Client::new();
    let res = client
        .post(&url)
        .json(&serde_json::json!({
            "sender_name": state.self_info.device_name,
            "text": text
        }))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Err(format!(
            "Server tujuan mengembalikan status {}",
            res.status()
        ));
    }
    Ok(())
}

#[tauri::command]
async fn send_file_to_peer(
    state: State<'_, LocalShareState>,
    ip: String,
    port: u16,
    file_path: String,
) -> Result<(), String> {
    let path = std::path::PathBuf::from(&file_path);
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Nama file tidak valid".to_string())?
        .to_string();

    let meta = tokio::fs::metadata(&path)
        .await
        .map_err(|e| e.to_string())?;
    let total_size = meta.len();

    let file = tokio::fs::File::open(&path)
        .await
        .map_err(|e| e.to_string())?;
    let body = reqwest::Body::from(file);

    let url = format!("http://{ip}:{port}/upload");
    let client = reqwest::Client::new();
    let res = client
        .post(&url)
        .header("x-file-name", file_name)
        .header("x-file-size", total_size.to_string())
        .header("x-sender-name", state.self_info.device_name.clone())
        .body(body)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !res.status().is_success() {
        return Err(format!("Upload gagal dengan status {}", res.status()));
    }
    Ok(())
}

#[tauri::command]
async fn respond_incoming_share(
    state: State<'_, LocalShareState>,
    id: String,
    accept: bool,
) -> Result<(), String> {
    let mut pending = state.pending_incoming.lock().await;
    match pending.remove(&id) {
        Some(tx) => {
            let _ = tx.send(accept);
            Ok(())
        }
        None => Err("Permintaan transfer tidak ditemukan atau sudah kedaluwarsa.".to_string()),
    }
}

#[tauri::command]
async fn open_stopwatch_window(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(mobile)]
    {
        let _ = app;
        return Err("Floating window hanya tersedia di Windows/Linux Desktop".to_string());
    }

    #[cfg(not(mobile))]
    {
        use tauri::{WebviewUrl, WebviewWindowBuilder};

        if let Some(existing) = app.get_webview_window("stopwatch-float") {
            let _ = existing.show();
            let _ = existing.set_focus();
            return Ok(());
        }

        WebviewWindowBuilder::new(
            &app,
            "stopwatch-float",
            WebviewUrl::App("/floating-stopwatch".into()),
        )
        .title("Stopwatch")
        .inner_size(270.0, 148.0)
        .min_inner_size(230.0, 125.0)
        .resizable(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(false)
        .build()
        .map_err(|e| e.to_string())?;

        Ok(())
    }
}

#[tauri::command]
async fn close_stopwatch_window(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(not(mobile))]
    {
        if let Some(win) = app.get_webview_window("stopwatch-float") {
            win.close().map_err(|e| e.to_string())?;
        }
    }
    #[cfg(mobile)]
    {
        let _ = app;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .expect("Gagal membaca app_data_dir");

            std::fs::create_dir_all(&app_dir)?;
            let db_path = app_dir.join("tracker.sqlite");

            // Inisialisasi Sqlite & migrasi sebelum UI tampil
            let pool = tauri::async_runtime::block_on(db::init_db(&db_path))
                .expect("Gagal inisialisasi Sqlite");

            // Bind port dinamis yang bekas bentrok (API lokal)
            let std_listener = std::net::TcpListener::bind("127.0.0.1:0")?;
            std_listener.set_nonblocking(true)?;
            let port = std_listener.local_addr()?.port();

            // Port HTTP lokal untuk streaming video Telegram (Range request)
            let stream_std_listener = std::net::TcpListener::bind("127.0.0.1:0")?;
            stream_std_listener.set_nonblocking(true)?;
            let stream_port = stream_std_listener.local_addr()?.port();

            // Jalankan Axum di background thread
            tauri::async_runtime::spawn(async move {
                let listener = tokio::net::TcpListener::from_std(std_listener)
                    .expect("gagal membuat listener");

                server::start(listener, pool).await;
            });

            // Bind port tetap 45679 untuk Local Share HTTP Server (Wi-Fi LAN)
            // agar mudah diizinkan di firewall Linux (UFW); fallback ke port acak jika bentrok.
            let share_std_listener = std::net::TcpListener::bind("0.0.0.0:45679")
                .or_else(|_| std::net::TcpListener::bind("0.0.0.0:0"))?;
            share_std_listener.set_nonblocking(true)?;
            let share_port = share_std_listener.local_addr()?.port();

            #[cfg(target_os = "android")]
            let download_dir = {
                let public_dir =
                    std::path::PathBuf::from("/storage/emulated/0/Download/DailyTracker");
                if std::fs::create_dir_all(&public_dir).is_ok() {
                    public_dir
                } else {
                    app.path()
                        .download_dir()
                        .unwrap_or_else(|_| app_dir.clone())
                        .join("DailyTracker")
                }
            };

            #[cfg(not(target_os = "android"))]
            let download_dir = app
                .path()
                .download_dir()
                .unwrap_or_else(|_| app_dir.clone())
                .join("DailyTracker");

            let share_state =
                local_share::init_state(app.handle().clone(), download_dir, share_port);
            modules::editor::set_txt_dir(share_state.download_dir.clone());
            local_share::start_udp_discovery(share_state.clone());

            let share_state_for_server = share_state.clone();
            tauri::async_runtime::spawn(async move {
                let listener = tokio::net::TcpListener::from_std(share_std_listener)
                    .expect("gagal membuat local share listener");

                local_share::start_http_server(listener, share_state_for_server).await;
            });

            app.manage(ServerPort(port));
            app.manage(share_state);

            // --- Telegram: state + server streaming video ---
            let telegram_cache_dir = app
                .path()
                .app_cache_dir()
                .unwrap_or_else(|_| app_dir.join("cache"))
                .join("telegram-video");
            let _ = std::fs::create_dir_all(&telegram_cache_dir);

            let telegram_state =
                telegram::init(app_dir.clone(), stream_port, telegram_cache_dir);
            let stream_ctx = telegram::stream_context(&telegram_state);

            tauri::async_runtime::spawn(async move {
                let listener = tokio::net::TcpListener::from_std(stream_std_listener)
                    .expect("gagal membuat telegram stream listener");
                if let Err(err) =
                    axum::serve(listener, telegram::stream_router(stream_ctx)).await
                {
                    eprintln!("Telegram stream server error: {err}");
                }
            });

            app.manage(telegram_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_api_port,
            get_share_info,
            get_discovered_peers,
            get_received_items,
            send_text_to_peer,
            send_file_to_peer,
            respond_incoming_share,
            open_stopwatch_window,
            close_stopwatch_window,
            telegram::tg_status,
            telegram::tg_save_config,
            telegram::tg_login_start,
            telegram::tg_login_code,
            telegram::tg_login_password,
            telegram::tg_logout,
            telegram::tg_list_media,
            telegram::tg_thumbnail,
            telegram::tg_stream_url,
            telegram::tg_video_cache_size,
            telegram::tg_clear_video_cache,
            telegram::tg_storage_channel,
            telegram::tg_upload_files,
            downloads::download_url
        ])
        .run(tauri::generate_context!())
        .expect("Gagal menjalankan tauri");
}
