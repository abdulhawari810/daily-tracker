import { playNotificationSound } from "./sound";

const NOTIFICATIONS_KEY = "daily-tracker-notifications-v1";
const MAX_NOTIFICATIONS = 200;
const UPDATE_EVENT = "daily-tracker:notifications-updated";
function emitUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
  }
}

export function loadNotifications() {
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveNotifications(items) {
  try {
    window.localStorage.setItem(
      NOTIFICATIONS_KEY,
      JSON.stringify(items.slice(0, MAX_NOTIFICATIONS)),
    );
    emitUpdate();
  } catch {
    // Abaikan jika storage penuh
  }
}

export function addNotification({
  source = "todo",
  kind = "due_today",
  title,
  body,
  refId = null,
}) {
  const current = loadNotifications();
  const item = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    source,
    kind,
    title: title || "Notifikasi",
    body: body || "",
    ref_id: refId,
    read: false,
    created_at: new Date().toISOString(),
  };
  saveNotifications([item, ...current]);
  playNotificationSound();
  return item;
}

export function markNotificationRead(id) {
  const next = loadNotifications().map((n) =>
    n.id === id ? { ...n, read: true } : n,
  );
  saveNotifications(next);
}

export function markAllNotificationsRead() {
  const next = loadNotifications().map((n) => ({ ...n, read: true }));
  saveNotifications(next);
}

export function deleteNotification(id) {
  const next = loadNotifications().filter((n) => n.id !== id);
  saveNotifications(next);
}

export function clearNotifications() {
  saveNotifications([]);
}

export function getUnreadCount() {
  return loadNotifications().filter((n) => !n.read).length;
}

export function subscribeNotifications(callback) {
  const handler = () => callback(loadNotifications());
  window.addEventListener(UPDATE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(UPDATE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
