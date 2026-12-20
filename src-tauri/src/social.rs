//! Command pendukung fitur sosial.
//!
//! Video Facebook: aplikasi tidak membundle ffmpeg/yt-dlp. Cukup kirim URL
//! video ke API/web service eksternal yang dikonfigurasi user, lalu ambil
//! link MP4 dari respons JSON-nya. Request dilakukan dari sisi Rust supaya
//! tidak terkena aturan CORS WebView.

use std::time::Duration;

use serde_json::Value;

fn collect_video_links(value: &Value, input_url: &str, out: &mut Vec<String>) {
    match value {
        Value::String(text) => {
            let lower = text.to_lowercase();
            let looks_like_video = lower.starts_with("http")
                && (lower.contains(".mp4") || lower.contains("/video"));
            if looks_like_video
                && text.as_str() != input_url
                && !out.iter().any(|item| item == text)
            {
                out.push(text.clone());
            }
        }
        Value::Array(items) => {
            for item in items {
                collect_video_links(item, input_url, out);
            }
        }
        Value::Object(map) => {
            for item in map.values() {
                collect_video_links(item, input_url, out);
            }
        }
        _ => {}
    }
}

/// Kirim URL video Facebook ke API eksternal dan kembalikan link MP4-nya.
///
/// Kontrak API: `POST <api_url>` dengan body JSON `{ "url": "<video_url>" }`,
/// header API key opsional (default `x-api-key`), respons JSON yang memuat
/// satu atau lebih URL video.
#[tauri::command]
pub async fn fb_video_links(
    api_url: String,
    api_key: Option<String>,
    api_key_header: Option<String>,
    video_url: String,
) -> Result<Vec<String>, String> {
    let api_url = api_url.trim().to_string();
    let video_url = video_url.trim().to_string();

    if !api_url.starts_with("http://") && !api_url.starts_with("https://") {
        return Err(
            "API URL belum diatur. Isi di Settings → Akun Sosial → API Video Downloader."
                .to_string(),
        );
    }
    if !video_url.starts_with("http://") && !video_url.starts_with("https://") {
        return Err("URL video Facebook tidak valid.".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;

    let mut request = client
        .post(&api_url)
        .json(&serde_json::json!({ "url": &video_url }));

    if let Some(key) = api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()) {
        let header_name = api_key_header
            .as_deref()
            .map(str::trim)
            .filter(|name| !name.is_empty())
            .unwrap_or("x-api-key");
        request = request.header(header_name, key);
    }

    // API yang di-hosting di RapidAPI butuh header host selain API key.
    let host = api_url
        .strip_prefix("https://")
        .or_else(|| api_url.strip_prefix("http://"))
        .and_then(|rest| rest.split('/').next())
        .unwrap_or("");
    if host.ends_with(".rapidapi.com") {
        request = request.header("X-RapidAPI-Host", host);
    }

    let response = request
        .send()
        .await
        .map_err(|e| format!("Gagal memanggil API: {e}"))?;

    let status = response.status();
    let body = response.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!("API mengembalikan {status}: {body}"));
    }

    let json: Value = serde_json::from_str(&body).map_err(|_| {
        let preview: String = body.chars().take(200).collect();
        format!("Respons API bukan JSON: {preview}")
    })?;

    let mut links = Vec::new();
    collect_video_links(&json, &video_url, &mut links);
    if links.is_empty() {
        return Err(
            "API tidak mengembalikan link video (.mp4). Periksa dokumentasi API-nya."
                .to_string(),
        );
    }

    links.truncate(10);
    Ok(links)
}
