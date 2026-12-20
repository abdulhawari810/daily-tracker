// Posisi tonton + riwayat tontonan per video, disimpan di localStorage perangkat.
const STORAGE_KEY = "daily-tracker.video-progress";
const MAX_ENTRIES = 300;
const MIN_RESUME_SECONDS = 5;

function readAll() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(all) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage penuh / diblokir: abaikan.
  }
}

function trim(all) {
  return Object.fromEntries(
    Object.entries(all)
      .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
      .slice(0, MAX_ENTRIES),
  );
}

function metadataOf(item) {
  if (!item || typeof item !== "object") return {};
  return {
    title: item.title,
    duration: item.duration,
    size: item.size,
    mimeType: item.mimeType,
    fileName: item.fileName,
    kind: item.kind,
    source: item.source,
  };
}

function idOf(item) {
  return typeof item === "object" && item !== null ? item.messageId : item;
}

export function getProgress(messageId) {
  const entry = readAll()[String(messageId)];
  return entry && Number.isFinite(entry.time) ? entry.time : 0;
}

/** Simpan posisi tonton terkini (sekaligus mencatat item ke riwayat). */
export function saveProgress(item, time) {
  const messageId = idOf(item);
  if (!messageId || !Number.isFinite(time) || time < MIN_RESUME_SECONDS) return;
  const all = readAll();
  all[String(messageId)] = {
    ...(all[String(messageId)] || {}),
    ...metadataOf(item),
    time,
    finished: false,
    updatedAt: Date.now(),
  };
  writeAll(trim(all));
}

/** Tandai video selesai ditonton; entri tetap ada di riwayat. */
export function markFinished(item) {
  const messageId = idOf(item);
  if (!messageId) return;
  const all = readAll();
  all[String(messageId)] = {
    ...(all[String(messageId)] || {}),
    ...metadataOf(item),
    time: 0,
    finished: true,
    updatedAt: Date.now(),
  };
  writeAll(trim(all));
}

/** Catat video sebagai "pernah dibuka" walau baru diputar sebentar. */
export function touchHistory(item) {
  const messageId = idOf(item);
  if (!messageId) return;
  const all = readAll();
  const existing = all[String(messageId)] || {};
  all[String(messageId)] = {
    ...existing,
    ...metadataOf(item),
    time: existing.time || 0,
    finished: existing.finished || false,
    updatedAt: Date.now(),
  };
  writeAll(trim(all));
}

/** Daftar riwayat, terbaru lebih dulu. */
export function getHistory() {
  return Object.entries(readAll())
    .map(([id, entry]) => ({ messageId: Number(id), ...entry }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function clearProgress(messageId) {
  const all = readAll();
  delete all[String(messageId)];
  writeAll(all);
}

export function clearAllProgress() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // abaikan
  }
}
