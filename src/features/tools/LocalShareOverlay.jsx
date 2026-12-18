import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { playNotificationSound } from "@/lib/sound";
import { formatBytes } from "@/lib/utils";

/**
 * Overlay global Local Share:
 * - progress bar tipis di paling atas (muncul di halaman mana pun)
 * - dialog konfirmasi terima file dari perangkat lain
 */
export default function LocalShareOverlay() {
  const [incomingQueue, setIncomingQueue] = useState([]);
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    let unlistenRequest;
    let unlistenProgress;

    const setup = async () => {
      try {
        unlistenRequest = await listen(
          "local-share://incoming-request",
          (event) => {
            if (!event.payload) return;
            playNotificationSound();
            setIncomingQueue((prev) => [...prev, event.payload]);
          },
        );
        unlistenProgress = await listen("local-share://progress", (event) => {
          setProgress(event.payload || null);
        });
      } catch {
        // Berjalan di luar runtime Tauri.
      }
    };

    setup();

    // Progress dari sisi pengirim (LocalSharePage) lewat event DOM.
    const onLocalProgress = (event) => {
      setProgress(event.detail || null);
    };
    window.addEventListener("daily-tracker:progress", onLocalProgress);

    return () => {
      unlistenRequest?.();
      unlistenProgress?.();
      window.removeEventListener("daily-tracker:progress", onLocalProgress);
    };
  }, []);

  useEffect(() => {
    if (!progress || !progress.done) return;
    const timer = window.setTimeout(() => setProgress(null), 1600);
    return () => window.clearTimeout(timer);
  }, [progress]);

  const current = incomingQueue[0] || null;

  const respond = async (accept) => {
    if (!current) return;
    try {
      await invoke("respond_incoming_share", {
        id: current.id,
        accept,
      });
    } catch {
      // Permintaan mungkin sudah kedaluwarsa.
    }
    setIncomingQueue((prev) => prev.slice(1));
  };

  const percent = Math.max(0, Math.min(100, progress?.percent ?? 0));

  return (
    <>
      {/* Progress bar paling atas, terlihat di semua halaman */}
      {progress && (
        <div
          className="pointer-events-none fixed inset-x-0 top-0 z-[95]"
          style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        >
          <div className="border-b border-border bg-card/95 px-3 py-1.5 shadow-sm">
            <div className="mx-auto flex max-w-6xl flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="flex min-w-0 items-center gap-1.5 font-medium">
                  {progress.direction === "receive" ? (
                    <ArrowDownLeft className="size-3 shrink-0" />
                  ) : (
                    <ArrowUpRight className="size-3 shrink-0" />
                  )}
                  <span className="truncate">
                    {progress.direction === "receive"
                      ? "Menerima"
                      : "Mengirim"}
                    : {progress.file_name}
                    {progress.totalCount > 1
                      ? ` (${progress.currentIndex}/${progress.totalCount})`
                      : ""}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatBytes(progress.transferred)} /{" "}
                  {formatBytes(progress.total)} · {percent}%
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-foreground transition-all duration-150"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Konfirmasi terima file dari perangkat lain */}
      <AlertDialog open={Boolean(current)}>
        <AlertDialogContent key={current?.id || "empty"}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Terima file dari {current?.sender_name || "perangkat lain"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-medium break-all text-foreground">
                {current?.file_name}
              </span>
              {current?.file_size
                ? ` (${formatBytes(current.file_size)})`
                : ""}{" "}
              akan disimpan ke folder <span className="font-mono">
                Downloads/DailyTracker
              </span>
              .
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => respond(false)}>
              Tolak
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => respond(true)}>
              Terima
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
