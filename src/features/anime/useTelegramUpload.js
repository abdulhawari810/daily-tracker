import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { animeKeys } from "./useAnimeFiles";

function sanitizeFileName(raw) {
  let name = String(raw || "");
  for (let i = 0; i < 3 && name.includes("%"); i += 1) {
    let decoded = name;
    try {
      decoded = decodeURIComponent(name);
    } catch {
      break;
    }
    if (decoded === name) break;
    name = decoded;
  }
  name = name
    .replace(/[\\/]/g, "_")
    .replace(/%3A/gi, "_")
    .replace(/%2F/gi, "_")
    .trim();
  return name || "file";
}

function baseName(path) {
  const withoutQuery = path.split(/[?#]/)[0];
  const segment = withoutQuery.split(/[\\/]/).pop() || withoutQuery;
  return sanitizeFileName(segment);
}

/** Nama asli dari bridge Android (ContentResolver), fallback ke segmen URI. */
function resolveFileName(path) {
  if (path.startsWith("content://") && typeof window !== "undefined") {
    const bridge = window.AndroidFileInfo;
    if (bridge && typeof bridge.displayName === "function") {
      try {
        const name = bridge.displayName(path);
        if (typeof name === "string" && name.trim()) {
          return sanitizeFileName(name);
        }
      } catch {
        // fallback di bawah
      }
    }
  }
  return baseName(path);
}

/**
 * Pilih banyak file lalu unggah berurutan ke channel "Gudang Pribadi".
 * Progres per file datang dari event `tg-upload-progress` (Rust).
 */
export function useTelegramUpload({ onFinished } = {}) {
  const queryClient = useQueryClient();
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  useEffect(() => {
    let unlisten = null;
    let disposed = false;

    listen("tg-upload-progress", (event) => {
      const progress = event.payload;
      setItems((previous) => {
        const next = [...previous];
        next[progress.fileIndex] = {
          ...(next[progress.fileIndex] || {}),
          ...progress,
        };
        return next;
      });
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const pickAndUpload = async () => {
    setError("");
    setSummary(null);

    let selected;
    try {
      selected = await open({
        multiple: true,
        title: "Pilih file untuk diunggah ke Gudang Pribadi",
      });
    } catch (err) {
      setError(String(err));
      return;
    }
    if (!selected) return;

    const paths = Array.isArray(selected) ? selected : [selected];
    const files = paths.map((path) => ({ path, name: resolveFileName(path) }));
    setItems(
      files.map((file) => ({
        fileName: file.name,
        status: "queued",
        uploaded: 0,
        total: 0,
      })),
    );
    setBusy(true);
    try {
      const result = await invoke("tg_upload_files", { files });

      // Catat hasil upload ke library lokal (folder Gudang Pribadi).
      for (const file of result.files || []) {
        if (file.messageId == null) continue;
        try {
          await api.post("/anime", {
            source: "gudang",
            telegramMessageId: file.messageId,
            fileNameAsli: file.fileName,
            fileSize: file.fileSize,
            uploadedAt: new Date().toISOString(),
          });
        } catch {
          // Upload sudah sukses; metadata bisa diimpor ulang nanti.
        }
      }
      await queryClient.invalidateQueries({ queryKey: animeKeys.all });

      setSummary(result);
      finishedRef.current?.(result);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return {
    items,
    busy,
    error,
    summary,
    pickAndUpload,
    clear: () => setItems([]),
  };
}
