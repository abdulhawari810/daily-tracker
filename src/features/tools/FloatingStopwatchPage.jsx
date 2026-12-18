import { getCurrentWindow } from "@tauri-apps/api/window";
import { useNavigate } from "react-router-dom";
import { Flag, Minimize2, Pause, Play, RotateCcw, X } from "lucide-react";
import { formatStopwatch, useSharedStopwatch } from "./useStopwatch";

export default function FloatingStopwatchPage() {
  const sw = useSharedStopwatch();
  const navigate = useNavigate();

  const isAndroid =
    typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

  const handleClose = async () => {
    if (isAndroid) {
      if (window.history.state?.idx > 0) {
        navigate(-1);
      } else {
        navigate("/tools", { replace: true });
      }
      return;
    }
    try {
      await getCurrentWindow().close();
    } catch {
      window.close();
    }
  };

  const handleMinimize = () => {
    // Ditangkap MainActivity Android -> enterPictureInPictureMode().
    try {
      window.location.href = "daily-tracker://pip";
    } catch {
      // PiP tidak tersedia.
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col justify-between border border-border bg-background p-3 text-foreground select-none">
      {/* Draggable Title Bar */}
      <div
        data-tauri-drag-region
        className="flex items-center justify-between border-b border-border pb-1.5 cursor-move"
      >
        <span
          data-tauri-drag-region
          className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground"
        >
          Stopwatch
        </span>
        <div className="flex items-center gap-1">
          {isAndroid && (
            <button
              type="button"
              onClick={handleMinimize}
              aria-label="Minimize ke overlay"
              title="Minimize ke overlay (Picture-in-Picture)"
              className="flex size-5 items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground"
            >
              <Minimize2 className="size-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup floating window"
            className="flex size-5 items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Timer Readout */}
      <div
        data-tauri-drag-region
        className="my-1 text-center tabular-nums text-3xl font-bold tracking-tight cursor-move"
      >
        {formatStopwatch(sw.elapsedMs)}
      </div>

      {/* Controls */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={sw.toggle}
          className="flex h-8 items-center justify-center gap-1 rounded-lg bg-foreground text-background text-xs font-medium hover:opacity-90"
        >
          {sw.isRunning ? (
            <>
              <Pause className="size-3.5" />
              Pause
            </>
          ) : (
            <>
              <Play className="size-3.5" />
              Start
            </>
          )}
        </button>

        <button
          type="button"
          onClick={sw.lap}
          disabled={sw.elapsedMs <= 0}
          className="flex h-8 items-center justify-center gap-1 rounded-lg border border-border bg-card text-xs font-medium hover:bg-muted disabled:opacity-40"
        >
          <Flag className="size-3.5" />
          Lap
        </button>

        <button
          type="button"
          onClick={sw.reset}
          disabled={sw.elapsedMs <= 0 && sw.laps.length === 0}
          className="flex h-8 items-center justify-center gap-1 rounded-lg border border-border bg-card text-xs font-medium hover:bg-muted disabled:opacity-40"
        >
          <RotateCcw className="size-3.5" />
          Reset
        </button>
      </div>
    </div>
  );
}
