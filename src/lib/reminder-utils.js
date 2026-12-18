import {
  Schedule,
  cancel,
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";

export function pad(n) {
  return String(n).padStart(2, "0");
}

export function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function isAndroidWebView() {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}

export function nativeIdFor(key) {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 2_147_483_646) + 1;
}

export function loadMap(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMap(key, map) {
  try {
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Abaikan jika localStorage penuh / tidak tersedia
  }
}

let permissionPromise = null;

function ensurePermission() {
  if (!permissionPromise) {
    permissionPromise = (async () => {
      try {
        if (await isPermissionGranted()) return true;
        return (await requestPermission()) === "granted";
      } catch {
        return false;
      }
    })();
  }
  return permissionPromise;
}

const schedulingKeys = new Set();

/**
 * Jadwalkan notifikasi sistem native (Android) pada waktu tertentu.
 * Tetap muncul walau WebView di-suspend, karena dijalankan lewat
 * AlarmManager oleh plugin notifikasi.
 */
export async function ensureNativeNotification({
  key,
  storageKey,
  title,
  body,
  dueMs,
}) {
  if (!isAndroidWebView() || schedulingKeys.has(key)) return;

  const scheduled = loadMap(storageKey);
  if (scheduled[key] === dueMs) return;

  schedulingKeys.add(key);
  try {
    if (!(await ensurePermission())) return;

    // Baca ulang setelah await: bisa saja key lain menyimpan jadwalnya
    // lebih dulu, sehingga map lama (yang dibaca sebelum await) sudah usang.
    const current = loadMap(storageKey);
    if (current[key] === dueMs) return;

    const id = nativeIdFor(key);
    try {
      await cancel([id]);
    } catch {
      // Belum ada jadwal lama dengan id ini.
    }

    sendNotification({
      id,
      title,
      body,
      schedule: Schedule.at(new Date(dueMs)),
      autoCancel: true,
    });

    current[key] = dueMs;
    saveMap(storageKey, current);
  } catch {
    // Plugin notifikasi tidak tersedia: abaikan.
  } finally {
    schedulingKeys.delete(key);
  }
}

export async function cancelNativeNotification({ key, storageKey }) {
  if (!isAndroidWebView()) return;

  const scheduled = loadMap(storageKey);
  if (!(key in scheduled)) return;

  try {
    await cancel([nativeIdFor(key)]);
  } catch {
    // Notifikasi mungkin sudah tampil/terhapus.
  }

  delete scheduled[key];
  saveMap(storageKey, scheduled);
}

/**
 * Kirim notifikasi OS saat ini juga (non-blocking).
 * `nativeKey` dipakai agar notifikasi langsung menggantikan notifikasi
 * terjadwal dengan id yang sama (tidak dobel).
 */
export async function notifyOS({ title, body, nativeKey = null }) {
  try {
    if (!(await ensurePermission())) return;

    const options = { title, body };
    if (nativeKey && isAndroidWebView()) {
      options.id = nativeIdFor(nativeKey);
    }
    Promise.resolve(sendNotification(options)).catch(() => {});
  } catch {
    // Abaikan jika tidak berjalan di runtime Tauri / daemon OS tidak merespons
  }
}
