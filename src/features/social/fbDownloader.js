// Pemanggilan API video downloader Facebook dilakukan dari WebView
// (fetch) agar tidak perlu membundle TLS/ffmpeg di aplikasi.
// API eksternal harus mengizinkan CORS dari origin aplikasi.

function collectVideoLinks(value, inputUrl, out) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    const looksLikeVideo =
      lower.startsWith("http") &&
      (lower.includes(".mp4") || lower.includes("/video"));
    if (looksLikeVideo && value !== inputUrl && !out.includes(value)) {
      out.push(value);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectVideoLinks(item, inputUrl, out));
    return;
  }
  if (value && typeof value === "object") {
    Object.values(value).forEach((item) =>
      collectVideoLinks(item, inputUrl, out),
    );
  }
}

export async function fetchFacebookVideoLinks({
  apiUrl,
  apiKey,
  apiKeyHeader,
  videoUrl,
}) {
  const url = (apiUrl || "").trim();
  if (!url) {
    throw new Error(
      "API URL belum diatur. Isi di Settings → Akun Sosial → API Video Downloader.",
    );
  }

  const headers = { "Content-Type": "application/json" };
  const key = (apiKey || "").trim();
  if (key) {
    headers[(apiKeyHeader || "").trim() || "x-api-key"] = key;
  }
  // API yang di-hosting di RapidAPI butuh header host selain API key.
  try {
    const host = new URL(url).hostname;
    if (host.endsWith(".rapidapi.com")) {
      headers["X-RapidAPI-Host"] = host;
    }
  } catch {
    // URL tidak valid: biarkan fetch yang melaporkan.
  }

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ url: videoUrl }),
    });
  } catch (err) {
    throw new Error(
      `Gagal memanggil API (${err?.message || err}). Pastikan API mengizinkan CORS.`,
    );
  }

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`API mengembalikan ${response.status}: ${text}`);
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Respons API bukan JSON: ${text.slice(0, 200)}`);
  }

  const links = [];
  collectVideoLinks(json, videoUrl, links);
  if (links.length === 0) {
    throw new Error(
      "API tidak mengembalikan link video (.mp4). Periksa dokumentasi API-nya.",
    );
  }
  return links.slice(0, 10);
}
