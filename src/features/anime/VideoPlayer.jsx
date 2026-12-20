import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FastForward,
  Lock,
  Maximize,
  Minimize,
  Pause,
  Play,
  Rewind,
  RotateCw,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatBytes, formatDuration } from "./format";
import { getProgress, markFinished, saveProgress, touchHistory } from "./progress";
import { useTgStreamUrl } from "./useTelegram";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SEEK_STEP = 10;

const IS_ANDROID =
  typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

const isLandscapeNow = () =>
  window.matchMedia?.("(orientation: landscape)")?.matches ?? false;

/**
 * WebView Android tidak mendukung Fullscreen API (wry membatalkan
 * onShowCustomView), jadi fullscreen asli dilakukan lewat immersive mode
 * native di MainActivity yang dipicu dengan skema URL ini.
 */
function setAndroidImmersive(enabled) {
  if (!IS_ANDROID) return;
  try {
    // const url = enabled
    //   ? "daily-tracker://immersive"
    //   : "daily-tracker://immersive-exit";

    // let iframe = document.getElementById("immersive-bridge");
    // if (!iframe) {
    //   iframe = document.createElement("iframe");
    //   iframe.id = "immersive-bridge";
    //   iframe.style.display = "none";
    //   document.body.appendChild(iframe);
    // }

    // iframe.src = url;
    //
    if (window.AndroidImmersive?.setImmersive) {
      window.AndroidImmersive.setImmersive(enabled);
      return;
    }
  } catch {
    // WebView lama tanpa handler skema: abaikan.
  }
}

/**
 * Kunci orientasi layar Android ke orientasi saat ini. Dipakai saat tombol
 * rotate ditekan: rotasi visual sudah diatur lewat CSS, jadi sensor tidak
 * boleh ikut memutar layar (menyebabkan rotasi ganda).
 */
async function lockScreenOrientation() {
  if (!IS_ANDROID) return;
  try {
    const orientation = screen.orientation;
    if (!orientation?.lock) return;
    const current = orientation.type || "portrait-primary";
    await orientation.lock(current);
  } catch {
    // API tidak didukung / ditolak: abaikan, rotasi CSS tetap jalan.
  }
}

function unlockScreenOrientation() {
  if (!IS_ANDROID) return;
  try {
    screen.orientation?.unlock?.();
  } catch {
    // abaikan
  }
}

export default function VideoPlayer({
  video,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
}) {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const barRef = useRef(null);
  const hideTimerRef = useRef(null);
  const lastSavedRef = useRef(0);
  const mediaElementRef = useRef(null);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [speedMenu, setSpeedMenu] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [locked, setLocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [rotated, setRotated] = useState(false);
  const [immersive, setImmersive] = useState(false);
  // Posisi pratinjau saat progress bar diseret (null = tidak sedang seret).
  const [scrubTime, setScrubTime] = useState(null);
  const scrubbingRef = useRef(false);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const modeRef = useRef({});
  modeRef.current = { rotated, immersive, isFullscreen };
  const closingRef = useRef(false);

  const streamUrl = useTgStreamUrl(video.messageId, video.source || "saved");

  // Reset saat pindah video + catat ke riwayat tontonan.
  useEffect(() => {
    touchHistory(video);
    setCurrent(0);
    setDuration(0);
    setBuffered(0);
    setPlaying(false);
    setSpeedMenu(false);
    setControlsVisible(true);
    setLocked(false);
  }, [video.messageId]);

  // Simpan posisi tonton saat video diganti atau player ditutup.
  useEffect(() => {
    return () => {
      const element = mediaElementRef.current;
      if (!element) return;
      if (
        Number.isFinite(element.duration) &&
        element.currentTime > element.duration - 5
      ) {
        return;
      }
      saveProgress(video, element.currentTime);
    };
  }, [video.messageId]);

  // Terapkan volume / mute / kecepatan ke elemen video
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    element.volume = volume;
    element.muted = muted;
    element.playbackRate = rate;
  }, [volume, muted, rate, video.messageId]);

  // Status fullscreen
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Auto-rotate: kalau perangkat sudah landscape, matikan rotasi CSS
  // supaya tampilan tidak terbalik dua kali.
  useEffect(() => {
    const mql = window.matchMedia?.("(orientation: landscape)");
    if (!mql) return undefined;
    const onChange = (event) => {
      if (event.matches) setRotated(false);
    };
    mql.addEventListener?.("change", onChange);
    return () => mql.removeEventListener?.("change", onChange);
  }, []);

  // Wake lock: layar tetap menyala selama player terbuka
  useEffect(() => {
    let sentinel = null;
    const request = async () => {
      try {
        if ("wakeLock" in navigator && !document.hidden) {
          sentinel = await navigator.wakeLock.request("screen");
        }
      } catch {
        // tidak didukung / ditolak
      }
    };
    request();
    return () => {
      sentinel?.release?.().catch(() => {});
    };
  }, []);

  // Auto-hide kontrol saat video berjalan
  useEffect(() => {
    window.clearTimeout(hideTimerRef.current);
    if (!controlsVisible || locked || !playing) return undefined;
    hideTimerRef.current = window.setTimeout(
      () => setControlsVisible(false),
      3000,
    );
    return () => window.clearTimeout(hideTimerRef.current);
  }, [controlsVisible, locked, playing, video.messageId]);

  const showControls = useCallback(() => setControlsVisible(true), []);

  const applyImmersive = useCallback((enabled) => {
    setImmersive(enabled);
    setAndroidImmersive(enabled);
  }, []);

  // Di Android, menonton video player langsung masuk mode immersive
  // (status bar & navigation bar disembunyikan) dan dipulihkan saat ditutup.
  useEffect(() => {
    if (!IS_ANDROID) return undefined;
    applyImmersive(true);
    return () => {
      setAndroidImmersive(false);
      unlockScreenOrientation();
    };
  }, [applyImmersive]);

  const handleClose = useCallback(() => {
    closingRef.current = true;
    if (window.history.state?.tgVideoPlayer) {
      window.history.back();
    }
    onClose();
  }, [onClose]);

  // Tombol back Android: keluar dari mode fullscreen dulu, baru tutup player.
  useEffect(() => {
    if (!window.history.state?.tgVideoPlayer) {
      window.history.pushState(
        { ...(window.history.state || {}), tgVideoPlayer: true },
        "",
      );
    }

    const onPopState = () => {
      if (closingRef.current) return;
      const mode = modeRef.current;
      if (mode.rotated || mode.immersive || mode.isFullscreen) {
        setRotated(false);
        setImmersive(false);
        setAndroidImmersive(false);
        unlockScreenOrientation();
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        window.history.pushState(
          { ...(window.history.state || {}), tgVideoPlayer: true },
          "",
        );
      } else {
        closeRef.current?.();
      }
    };

    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      // Pastikan immersive & kunci orientasi selalu dilepas saat player ditutup.
      setAndroidImmersive(false);
      unlockScreenOrientation();
    };
  }, []);

  const toggle = useCallback(() => {
    const element = videoRef.current;
    if (!element) return;
    if (element.paused) {
      element.play().catch(() => {});
    } else {
      element.pause();
    }
    showControls();
  }, [showControls]);

  const seek = (value) => {
    const element = videoRef.current;
    if (!element) return;
    const target = Math.min(Math.max(value, 0), duration || value);
    element.currentTime = target;
    setCurrent(target);
  };

  const seekBy = (delta) => {
    seek((videoRef.current?.currentTime ?? 0) + delta);
    showControls();
  };

  // Rasio 0..1 posisi pointer terhadap lebar progress bar.
  const ratioFromPointer = (event) => {
    const bar = barRef.current;
    if (!bar) return null;
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return null;
    return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  };

  // Saat menyeret: tampilkan posisi pointer saja (tanpa seek ke Telegram di
  // setiap gerakan). Seek dilakukan sekali saat pointer dilepas.
  const beginScrub = (event) => {
    if (!duration) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture tidak didukung: tetap bisa scrub via move.
    }
    scrubbingRef.current = true;
    const ratio = ratioFromPointer(event);
    if (ratio !== null) setScrubTime(ratio * duration);
  };

  const moveScrub = (event) => {
    if (!scrubbingRef.current) return;
    const ratio = ratioFromPointer(event);
    if (ratio !== null) setScrubTime(ratio * duration);
  };

  const endScrub = (event) => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    const ratio = ratioFromPointer(event);
    const target = ratio !== null ? ratio * duration : scrubTime;
    setScrubTime(null);
    if (target != null) seek(target);
    showControls();
  };

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (IS_ANDROID) {
      // Fullscreen asli via immersive mode native (auto rotate aktif).
      const next = !(rotated || immersive);
      setRotated(next);
      applyImmersive(next);
      if (next) {
        await lockScreenOrientation();
      } else {
        unlockScreenOrientation();
      }
      return;
    }
    try {
      await containerRef.current?.requestFullscreen?.();
    } catch {
      setRotated((value) => !value);
    }
  };

  const rotate = async () => {
    if (IS_ANDROID) {
      const next = !rotated;
      setRotated(next);
      applyImmersive(next);
      // Rotasi visual sudah diatur CSS, jadi kunci orientasi agar sensor
      // Android tidak ikut memutar layar (rotasi ganda).
      if (next) {
        await lockScreenOrientation();
      } else {
        unlockScreenOrientation();
      }
      return;
    }
    // Desktop: coba kunci orientasi native, fallback rotasi visual.
    try {
      if (!document.fullscreenElement) {
        await containerRef.current?.requestFullscreen?.();
      }
      const orientation = screen.orientation;
      if (!orientation?.lock) throw new Error("orientation lock unsupported");
      const isLandscape = orientation.type?.startsWith("landscape");
      await orientation.lock(isLandscape ? "portrait" : "landscape");
      setRotated(false);
    } catch {
      setRotated((value) => !value);
    }
  };

  const togglePip = async () => {
    const element = videoRef.current;
    if (!element) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await element.requestPictureInPicture();
      }
    } catch {
      // PiP tidak didukung
    }
  };

  const minimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch {
      onClose();
    }
  };

  const maximize = async () => {
    try {
      const win = getCurrentWindow();
      if (await win.isMaximized()) {
        await win.unmaximize();
      } else {
        await win.maximize();
      }
    } catch {
      await toggleFullscreen();
    }
  };

  const onTimeUpdate = (event) => {
    const element = event.currentTarget;
    setCurrent(element.currentTime);
    if (element.buffered.length > 0) {
      setBuffered(element.buffered.end(element.buffered.length - 1));
    }
    const now = Date.now();
    if (now - lastSavedRef.current > 5000) {
      lastSavedRef.current = now;
      saveProgress(video, element.currentTime);
    }
  };

  // Keyboard shortcuts ala YouTube
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.target instanceof HTMLInputElement) return;
      switch (event.code) {
        case "Space":
          event.preventDefault();
          toggle();
          break;
        case "ArrowRight":
          seekBy(5);
          break;
        case "ArrowLeft":
          seekBy(-5);
          break;
        case "ArrowUp":
          setVolume((v) => Math.min(1, v + 0.1));
          break;
        case "ArrowDown":
          setVolume((v) => Math.max(0, v - 0.1));
          break;
        case "KeyM":
          setMuted((m) => !m);
          break;
        case "KeyF":
          toggleFullscreen();
          break;
        case "KeyN":
          if (hasNext) onNext();
          break;
        case "KeyP":
          if (hasPrev) onPrev();
          break;
        case "Escape":
          if (!document.fullscreenElement) onClose();
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toggle, hasNext, hasPrev, onNext, onPrev, onClose, duration]);

  // Saat menyeret, tampilkan posisi pratinjau agar tidak ditimpa timeupdate.
  const shownCurrent = scrubTime ?? current;
  const playedPct = duration ? (shownCurrent / duration) * 100 : 0;
  const bufferedPct = duration ? (buffered / duration) * 100 : 0;
  const pipSupported =
    typeof document !== "undefined" && document.pictureInPictureEnabled;
  const fullscreenActive = isFullscreen || rotated || immersive;
  {
    /* Handle untuk memunculkan kontrol saat tersembunyi */
  }

  return (
    <div
      className={`fixed z-[80] flex flex-col bg-background ${rotated ? "" : "inset-0"}`}
      onClick={showControls}
      style={
        rotated
          ? {
              top: "47%",
              left: "50%",
              width: "100vh",
              height: "100vw",
              transform: "translate(-50%, -50%) rotate(90deg)",
            }
          : {
              top: "-2%",
            }
      }
    >
      {/* Header player (disembunyikan saat mode landscape visual) */}
      {!rotated && (
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{video.title}</p>
            <p className="truncate text-[10px] text-muted-foreground">
              {formatBytes(video.size)}
              {video.fileName ? ` · ${video.fileName}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={minimize}
              aria-label="Minimize"
            >
              <Minimize className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={maximize}
              aria-label="Maximize"
            >
              <Maximize className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleClose}
              aria-label="Tutup player"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Video + overlay kontrol */}
      <div
        ref={containerRef}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black"
        onMouseMove={showControls}
        onClick={(event) => {
          if (locked) return;
          if (event.target.closest("button, input, [role='slider'], a")) return;
          setControlsVisible((visible) => !visible);
        }}
        onDoubleClick={(event) => {
          if (locked) return;
          if (event.target.closest("button, input, [role='slider'], a")) return;
          seekBy(SEEK_STEP);
        }}
      >
        {streamUrl.data ? (
          <video
            key={video.messageId}
            ref={videoRef}
            src={streamUrl.data}
            autoPlay
            playsInline
            className="max-h-full w-full object-contain"
            onPlay={() => setPlaying(true)}
            onPause={(event) => {
              setPlaying(false);
              setControlsVisible(true);
              saveProgress(video, event.currentTarget.currentTime);
            }}
            onTimeUpdate={onTimeUpdate}
            onProgress={onTimeUpdate}
            onLoadedMetadata={(event) => {
              const element = event.currentTarget;
              mediaElementRef.current = element;
              const total = element.duration || video.duration || 0;
              setDuration(total);
              // Lanjutkan dari posisi terakhir bila ada.
              const saved = getProgress(video.messageId);
              if (saved > 5 && (!total || saved < total - 5)) {
                element.currentTime = saved;
                setCurrent(saved);
              }
            }}
            onEnded={() => {
              markFinished(video);
              if (hasNext) onNext();
            }}
          />
        ) : (
          <div className="flex items-center gap-2 px-6 text-xs text-muted-foreground">
            {streamUrl.isError ? (
              <span className="text-center">
                Gagal memuat stream: {String(streamUrl.error)}
              </span>
            ) : (
              <>Menyiapkan stream...</>
            )}
          </div>
        )}

        {/* Overlay kontrol */}
        <div
          className={`absolute inset-0 flex flex-col justify-between transition-opacity duration-200 ${
            controlsVisible && !locked
              ? "opacity-100"
              : "pointer-events-none opacity-0"
          }`}
        >
          {/* Tengah: ±10 detik · prev · play/pause · next · +10 detik */}
          <div className="flex flex-1 items-center justify-center gap-4 text-white">
            <button
              type="button"
              onClick={() => seekBy(-SEEK_STEP)}
              aria-label={`Mundur ${SEEK_STEP} detik`}
              className="rounded-full bg-black/40 p-2.5"
            >
              <Rewind className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => hasPrev && onPrev()}
              disabled={!hasPrev}
              aria-label="Video sebelumnya"
              className="rounded-full bg-black/40 p-2.5 disabled:opacity-30"
            >
              <ChevronLeft className="size-6" />
            </button>
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? "Pause" : "Play"}
              className="rounded-full bg-black/50 p-4"
            >
              {playing ? (
                <Pause className="size-7" />
              ) : (
                <Play className="size-7" />
              )}
            </button>
            <button
              type="button"
              onClick={() => hasNext && onNext()}
              disabled={!hasNext}
              aria-label="Video berikutnya"
              className="rounded-full bg-black/40 p-2.5 disabled:opacity-30"
            >
              <ChevronRight className="size-6" />
            </button>
            <button
              type="button"
              onClick={() => seekBy(SEEK_STEP)}
              aria-label={`Maju ${SEEK_STEP} detik`}
              className="rounded-full bg-black/40 p-2.5"
            >
              <FastForward className="size-5" />
            </button>
          </div>

          {/* Bawah: progress + tombol */}
          <div className="bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 pb-2.5 pt-8 text-white">
            {/* Progress bar */}
            <div className="flex items-center gap-2 text-[10px] tabular-nums">
              <span>{formatDuration(shownCurrent)}</span>
              <div
                ref={barRef}
                role="slider"
                aria-label="Posisi video"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(shownCurrent)}
                tabIndex={0}
                className="relative h-1.5 flex-1 cursor-pointer touch-none rounded-full bg-white/25"
                onPointerDown={beginScrub}
                onPointerMove={moveScrub}
                onPointerUp={endScrub}
                onPointerCancel={endScrub}
                onLostPointerCapture={() => {
                  if (scrubbingRef.current) {
                    scrubbingRef.current = false;
                    setScrubTime(null);
                  }
                }}
              >
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-white/40"
                  style={{ width: `${bufferedPct}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-white"
                  style={{ width: `${playedPct}%` }}
                />
                <div
                  className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
                  style={{ left: `${playedPct}%` }}
                />
              </div>
              <span>{formatDuration(duration)}</span>
            </div>

            {/* Tombol kontrol */}
            <div className="mt-1.5 flex items-center justify-between gap-1">
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={toggle}
                  aria-label={playing ? "Pause" : "Play"}
                  className="rounded-full p-1.5 hover:bg-white/15"
                >
                  {playing ? (
                    <Pause className="size-4" />
                  ) : (
                    <Play className="size-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => hasPrev && onPrev()}
                  disabled={!hasPrev}
                  aria-label="Video sebelumnya"
                  className="rounded-full p-1.5 hover:bg-white/15 disabled:opacity-30"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => hasNext && onNext()}
                  disabled={!hasNext}
                  aria-label="Video berikutnya"
                  className="rounded-full p-1.5 hover:bg-white/15 disabled:opacity-30"
                >
                  <ChevronRight className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => seekBy(-SEEK_STEP)}
                  aria-label={`Mundur ${SEEK_STEP} detik`}
                  className="hidden rounded-full p-1.5 hover:bg-white/15 sm:block"
                >
                  <Rewind className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => seekBy(SEEK_STEP)}
                  aria-label={`Maju ${SEEK_STEP} detik`}
                  className="hidden rounded-full p-1.5 hover:bg-white/15 sm:block"
                >
                  <FastForward className="size-4" />
                </button>

                <div className="hidden items-center gap-1 sm:flex">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? "Nyalakan suara" : "Bisukan"}
                    className="rounded-full p-1.5 hover:bg-white/15"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="size-4" />
                    ) : (
                      <Volume2 className="size-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      setVolume(next);
                      setMuted(next === 0);
                    }}
                    aria-label="Volume"
                    className="h-1 w-16 cursor-pointer accent-white"
                  />
                </div>
              </div>

              <div className="flex items-center gap-0.5">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setSpeedMenu((open) => !open);
                      showControls();
                    }}
                    aria-label="Kecepatan putar"
                    className="rounded-full px-1.5 py-1 text-[10px] font-bold hover:bg-white/15"
                  >
                    {rate}x
                  </button>
                  {speedMenu && (
                    <div className="absolute bottom-8 right-0 flex flex-col rounded-lg border border-border bg-card p-1 text-foreground shadow-lg">
                      {SPEEDS.map((speed) => (
                        <button
                          key={speed}
                          type="button"
                          onClick={() => {
                            setRate(speed);
                            setSpeedMenu(false);
                          }}
                          className={`rounded px-3 py-1 text-left text-[11px] whitespace-nowrap hover:bg-muted ${
                            rate === speed ? "font-bold" : ""
                          }`}
                        >
                          {speed}x
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={rotate}
                  aria-label="Putar orientasi layar"
                  className="rounded-full p-1.5 hover:bg-white/15"
                >
                  <RotateCw className="size-4" />
                </button>

                {pipSupported && (
                  <button
                    type="button"
                    onClick={togglePip}
                    aria-label="Picture in Picture"
                    className="rounded-full p-1.5 text-[9px] font-bold hover:bg-white/15"
                  >
                    PiP
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setLocked(true);
                    setControlsVisible(false);
                  }}
                  aria-label="Kunci layar"
                  className="rounded-full p-1.5 hover:bg-white/15"
                >
                  <Lock className="size-4" />
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={
                    fullscreenActive ? "Keluar fullscreen" : "Fullscreen"
                  }
                  className="rounded-full p-1.5 hover:bg-white/15"
                >
                  {fullscreenActive ? (
                    <Minimize className="size-4" />
                  ) : (
                    <Maximize className="size-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Tombol buka kunci saat layar terkunci */}
        {locked && (
          <button
            type="button"
            onClick={() => {
              setLocked(false);
              setControlsVisible(true);
            }}
            aria-label="Buka kunci layar"
            className="absolute right-3 top-3 rounded-full bg-black/60 p-2.5 text-white"
          >
            <Unlock className="size-5" />
          </button>
        )}
      </div>
    </div>
  );
}
