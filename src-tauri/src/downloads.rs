//! Unduh file (mis. asset rilis GitHub) langsung ke folder Download.

use std::path::PathBuf;

use futures_util::StreamExt;
use tokio::io::AsyncWriteExt;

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
        .unwrap_or("download.bin");
    let cleaned: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ' ') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() {
        "download.bin".to_string()
    } else {
        cleaned
    }
}

/// Unduh `url` ke folder Download dan kembalikan path file yang tersimpan.
#[tauri::command]
pub async fn download_url(url: String, filename: Option<String>) -> Result<String, String> {
    let url = url.trim().to_string();
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("URL tidak valid.".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(600))
        .build()
        .map_err(|e| e.to_string())?;

    let response = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Gagal mengunduh: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("Server mengembalikan {}", response.status()));
    }

    let name = filename
        .as_deref()
        .filter(|name| !name.trim().is_empty())
        .map(sanitize_filename)
        .or_else(|| {
            url.split('?')
                .next()
                .and_then(|path| path.rsplit('/').next())
                .map(sanitize_filename)
        })
        .unwrap_or_else(|| "download.bin".to_string());

    let dir = resolve_download_dir();
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| e.to_string())?;
    let path = dir.join(&name);
    let tmp = path.with_extension("part");

    let mut file = tokio::fs::File::create(&tmp)
        .await
        .map_err(|e| e.to_string())?;
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| e.to_string())?;
        file.write_all(&chunk).await.map_err(|e| e.to_string())?;
    }
    file.flush().await.map_err(|e| e.to_string())?;
    drop(file);

    // Rename atomik: file final hanya muncul setelah unduhan lengkap.
    tokio::fs::rename(&tmp, &path)
        .await
        .map_err(|e| e.to_string())?;

    Ok(path.to_string_lossy().to_string())
}
