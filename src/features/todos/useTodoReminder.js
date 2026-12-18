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
import { useTodos, useUpdateTodo } from "./useTodos";

// Dedup notifikasi "done" manual (format lama).
const STORAGE_KEY = "daily-tracker-notified-todos-v2";
// Dedup auto-expire: { [todoId]: dueMs } yang sudah ditangani.
const REMINDER_KEY = "daily-tracker-todo-reminders-v3";
// Jadwal notifikasi native Android: { [todoId]: dueMs }.
const SCHEDULED_KEY = "daily-tracker-todo-scheduled-v1";

/**
 * Batas waktu dalam epoch-ms.
 *
 * - Tanggal + jam  -> tepat di waktu tersebut
 * - Hanya jam      -> dianggap hari ini (ini kasus yang dulu selalu gagal,
 *                     karena tanpa due_date fungsi lama mengembalikan null)
 * - Hanya tanggal  -> akhir hari (23:59)
 */
export function getDueTimestampMs(todo) {
  if (!todo) return null;
  const dueTime = todo.due_time ? String(todo.due_time).slice(0, 5) : "";
  const rawDate = todo.due_date ? String(todo.due_date).slice(0, 10) : "";
  const dueDate = rawDate || (dueTime ? todayISO() : "");
  if (!dueDate) return null;

  const target = new Date(`${dueDate}T${dueTime || "23:59"}:00`);
  const ms = target.getTime();
  return Number.isNaN(ms) ? null : ms;
}

export async function triggerTodoNotification({
  kind = "status",
  title,
  body,
  refId = null,
}) {
  // Jika kind === "done", pastikan hanya dikirim 1x per Todo per hari.
  if (kind === "done" && refId) {
    const today = todayISO();
    const notifiedMap = loadMap(STORAGE_KEY);
    const list = Array.isArray(notifiedMap[today]) ? notifiedMap[today] : [];
    const doneKey = `${refId}:done`;
    if (list.includes(doneKey)) {
      return;
    }
    saveMap(STORAGE_KEY, { ...notifiedMap, [today]: [...list, doneKey] });
  }

  // 1. Simpan ke riwayat notifikasi aplikasi
  addNotification({
    source: "todo",
    kind,
    title,
    body,
    refId,
  });

  // 2. Kirim notifikasi sistem OS secara non-blocking
  await notifyOS({ title, body, nativeKey: refId });
}

export function clearTodoNotified(todoId) {
  if (!todoId) return;

  const today = todayISO();
  const notifiedMap = loadMap(STORAGE_KEY);
  const list = Array.isArray(notifiedMap[today]) ? notifiedMap[today] : [];
  const filtered = list.filter((key) => !String(key).startsWith(`${todoId}:`));
  if (filtered.length !== list.length) {
    saveMap(STORAGE_KEY, { ...notifiedMap, [today]: filtered });
  }

  const reminders = loadMap(REMINDER_KEY);
  if (todoId in reminders) {
    delete reminders[todoId];
    saveMap(REMINDER_KEY, reminders);
  }

  cancelNativeNotification({ key: todoId, storageKey: SCHEDULED_KEY });
}

export function getTodoReminderState(todo) {
  if (!todo || todo.status === "done") return null;

  const dueMs = getDueTimestampMs(todo);
  if (dueMs === null) return null;

  const due = new Date(dueMs);
  const dueDate = `${due.getFullYear()}-${pad(due.getMonth() + 1)}-${pad(due.getDate())}`;
  const dueTime = `${pad(due.getHours())}:${pad(due.getMinutes())}`;

  if (dueMs <= Date.now()) {
    return {
      kind: "overdue",
      title: "Todo Melewati Batas Waktu",
      body: `${todo.title} (Tenggat: ${dueDate} ${dueTime})`,
    };
  }

  if (dueDate === todayISO()) {
    return {
      kind: "due_today",
      title: "Pengingat Todo Hari Ini",
      body: `${todo.title} (Batas waktu: ${dueTime})`,
    };
  }

  return null;
}

export function useTodoReminder() {
  const { data: todos = [] } = useTodos();
  const updateTodo = useUpdateTodo();

  const updateTodoRef = useRef(updateTodo);
  updateTodoRef.current = updateTodo;

  const todosRef = useRef(todos);
  todosRef.current = todos;

  const processingIdsRef = useRef(new Set());

  const runDueCheck = useCallback(() => {
    const nowMs = Date.now();

    for (const todo of todosRef.current || []) {
      if (!todo || todo.status === "done") continue;

      const dueMs = getDueTimestampMs(todo);
      if (dueMs === null || dueMs > nowMs) continue;
      if (processingIdsRef.current.has(todo.id)) continue;

      // Sudah pernah ditangani untuk deadline ini?
      const reminders = loadMap(REMINDER_KEY);
      if (reminders[todo.id] === dueMs) continue;
      reminders[todo.id] = dueMs;
      saveMap(REMINDER_KEY, reminders);

      processingIdsRef.current.add(todo.id);

      // 1. Otomatis checked (SQLite + optimistic update UI)
      updateTodoRef.current.mutate(
        { id: todo.id, status: "done" },
        {
          onError: () => {
            // Gagal simpan: izinkan dicoba lagi pada detik berikutnya.
            const map = loadMap(REMINDER_KEY);
            if (map[todo.id] === dueMs) {
              delete map[todo.id];
              saveMap(REMINDER_KEY, map);
            }
          },
          onSettled: () => {
            processingIdsRef.current.delete(todo.id);
          },
        },
      );

      // 2. Notifikasi langsung pada detik itu juga
      const due = new Date(dueMs);
      triggerTodoNotification({
        kind: "overdue",
        title: "Todo Melewati Batas Waktu",
        body: `"${todo.title}" melewati batas waktu (${pad(due.getHours())}:${pad(
          due.getMinutes(),
        )}) dan otomatis ditandai selesai.`,
        refId: todo.id,
      });
    }
  }, []);

  // Cek tiap detik + langsung saat aplikasi kembali tampil/foreground.
  useEffect(() => {
    const tickId = window.setInterval(runDueCheck, 1000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") runDueCheck();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", runDueCheck);

    runDueCheck();

    return () => {
      window.clearInterval(tickId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", runDueCheck);
    };
  }, [runDueCheck]);

  // Segera cek ulang setiap daftar todo berubah.
  useEffect(() => {
    runDueCheck();
  }, [todos, runDueCheck]);

  // Jadwalkan notifikasi sistem native untuk deadline yang belum lewat,
  // dan batalkan jadwal untuk todo yang sudah selesai/berubah.
  useEffect(() => {
    if (!Array.isArray(todos)) return;
    const nowMs = Date.now();

    for (const todo of todos) {
      if (!todo) continue;
      const dueMs = getDueTimestampMs(todo);
      if (todo.status === "done" || dueMs === null || dueMs <= nowMs) {
        cancelNativeNotification({
          key: todo.id,
          storageKey: SCHEDULED_KEY,
        });
      } else {
        ensureNativeNotification({
          key: todo.id,
          storageKey: SCHEDULED_KEY,
          title: "Todo Melewati Batas Waktu",
          body: `"${todo.title}" sudah melewati batas waktu.`,
          dueMs,
        });
      }
    }
  }, [todos]);
}
