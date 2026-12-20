import { invoke } from "@tauri-apps/api/core";

// Request ke API eksternal dilakukan di backend Rust,
// jadi tidak terkena aturan CORS WebView.
export function fetchFacebookVideoLinks({
  apiUrl,
  apiKey,
  apiKeyHeader,
  videoUrl,
}) {
  return invoke("fb_video_links", {
    apiUrl,
    apiKey: apiKey || null,
    apiKeyHeader: apiKeyHeader || null,
    videoUrl,
  });
}
