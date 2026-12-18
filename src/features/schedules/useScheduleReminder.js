import { useCallback, useEffect, useRef } from "react";
import { addNotification } from "@/lib/notifications";
import {
  cancelNativeNotification,
  ensureNativeNotification,
  loadMap,
  notifyOS,
  pad,
  saveMap,
  todayISO,
} from "@/lib/reminder-utils";
import { useSchedules, useUpdateSchedule } from "./useSchedules";

// Fase yang sudah ditangani: { [`${id}:start`]: ms, [`${id}:end`]: ms }
const HANDLED_KEY = "daily-tracker-schedule-handled-v1";
// Jadwal notifikasi native Android: { [`${id}:start`|`${id}:end`]: ms }
const SCHEDULED_KEY = "daily-tracker-schedule-scheduled-v1";

// Notifikasi hanya dikirim jika masih dalam jendela ini setelah waktu
// trigger, supaya membuka app lama tidak memunculkan notifikasi lama
// secara beruntun.
const NOTIFY_GRACE_MS = 10 * 60 * 1000;

function formatTime(ms) {
  const date = new Date(ms);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Waktu mulai & selesai event dalam epoch-ms.
 * Mendukung event yang melewati tengah malam (mis. 22:00 - 01:00).
 */
export function getScheduleTimes(item) {
  if (!item || item.is_all_day) return { startMs: null, endMs: null };

  const eventDate = item.event_date ? String(item.event_date).slice(0, 10) : "";
  if (!eventDate) return { startMs: null, endMs: null };

  const startTime = item.start_time ? String(item.start_time).slice(0, 5) : "";
  const endTime = item.end_time ? String(item.end_time).slice(0, 5) : "";

  const startMs = startTime
    ? new Date(`${eventDate}T${startTime}:00`).getTime()
    : null;
  let endMs = endTime ? new Date(`${eventDate}T${endTime}:00`).getTime() : null;

  // Event berakhir keesokan harinya.
  if (startMs !== null && endMs !== null && endMs <= startMs) {
    endMs += 24 * 60 * 60 * 1000;
  }

  return {
    startMs: startMs !== null && Number.isNaN(startMs) ? null : startMs,
    endMs: endMs !== null && Number.isNaN(endMs) ? null : endMs,
  };
}

async function triggerScheduleNotification({
  kind,
  title,
  body,
  refId,
  phase,
}) {
  addNotification({
    source: "schedule",
    kind,
    title,
    body,
    refId,
  });

  await notifyOS({
    title,
    body,
    nativeKey: refId && phase ? `${refId}:${phase}` : refId,
  });
}

export function useScheduleReminder() {
  const { data: schedules = [] } = useSchedules();
  const updateSchedule = useUpdateSchedule();

  const updateRef = useRef(updateSchedule);
  updateRef.current = updateSchedule;

  const schedulesRef = useRef(schedules);
  schedulesRef.current = schedules;

  const processingRef = useRef(new Set());

  const runCheck = useCallback(() => {
    const nowMs = Date.now();
    const today = todayISO();
    const handled = loadMap(HANDLED_KEY);
    let handledChanged = false;

    for (const item of schedulesRef.current || []) {
      if (!item || Boolean(item.is_completed)) continue;

      const eventDate = item.event_date
        ? String(item.event_date).slice(0, 10)
        : "";
      // Lewati event hari-hari sebelumnya agar tidak muncul notifikasi
      // lama beruntun saat app dibuka.
      if (!eventDate || eventDate < today) continue;

      const { startMs, endMs } = getScheduleTimes(item);

      // --- Fase mulai ---
      if (startMs !== null && nowMs >= startMs) {
        const key = `${item.id}:start`;
        if (handled[key] !== startMs) {
          handled[key] = startMs;
          handledChanged = true;
          if (nowMs - startMs <= NOTIFY_GRACE_MS) {
            triggerScheduleNotification({
              kind: "started",
              title: "Jadwal Dimulai",
              body: `"${item.title}" dimulai sekarang (${formatTime(startMs)}).`,
              refId: item.id,
              phase: "start",
            });
          }
        }
      }

      // --- Fase selesai: notifikasi + otomatis checked ---
      if (endMs !== null && nowMs >= endMs) {
        const key = `${item.id}:end`;
        if (handled[key] !== endMs) {
          handled[key] = endMs;
          handledChanged = true;

          if (nowMs - endMs <= NOTIFY_GRACE_MS) {
            triggerScheduleNotification({
              kind: "ended",
              title: "Jadwal Selesai",
              body: `"${item.title}" telah berakhir (${formatTime(endMs)}).`,
              refId: item.id,
              phase: "end",
            });
          }

          if (!processingRef.current.has(item.id)) {
            processingRef.current.add(item.id);
            updateRef.current.mutate(
              { id: item.id, is_completed: true },
              {
                onSettled: () => {
                  processingRef.current.delete(item.id);
                },
              },
            );
          }
        }
      }
    }

    if (handledChanged) saveMap(HANDLED_KEY, handled);
  }, []);

  // Cek tiap detik + langsung saat aplikasi kembali tampil/foreground.
  useEffect(() => {
    const tickId = window.setInterval(runCheck, 1000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") runCheck();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", runCheck);

    runCheck();

    return () => {
      window.clearInterval(tickId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", runCheck);
    };
  }, [runCheck]);

  // Segera cek ulang setiap daftar jadwal berubah.
  useEffect(() => {
    runCheck();
  }, [schedules, runCheck]);

  // Jadwalkan notifikasi native untuk start & end yang belum lewat,
  // dan batalkan jadwal untuk event yang selesai/diubah.
  useEffect(() => {
    if (!Array.isArray(schedules)) return;
    const nowMs = Date.now();

    for (const item of schedules) {
      if (!item) continue;

      const isDone = Boolean(item.is_completed);
      const { startMs, endMs } = getScheduleTimes(item);

      for (const [phase, ms, label] of [
        ["start", startMs, "Jadwal Dimulai"],
        ["end", endMs, "Jadwal Selesai"],
      ]) {
        const key = `${item.id}:${phase}`;

        if (isDone || ms === null || ms <= nowMs) {
          cancelNativeNotification({ key, storageKey: SCHEDULED_KEY });
        } else {
          ensureNativeNotification({
            key,
            storageKey: SCHEDULED_KEY,
            title: label,
            body:
              phase === "start"
                ? `"${item.title}" dimulai sekarang.`
                : `"${item.title}" telah berakhir.`,
            dueMs: ms,
          });
        }
      }
    }
  }, [schedules]);
}
