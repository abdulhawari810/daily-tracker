import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  ChevronRight,
  Clock,
  Film,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  Phone,
  Play,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { FastInput } from "@/components/ui/fast-input";
import VideoPlayer from "./VideoPlayer";
import { formatBytes, formatDate, formatDuration } from "./format";
import {
  SOURCE_LABELS,
  SOURCE_ORDER,
  episodeLabel,
  fileToVideo,
  groupAnimeFiles,
  playableFiles,
} from "./library";
import { clearAllProgress, getHistory } from "./progress";
import {
  animeKeys,
  useAnimeFiles,
  useDeleteAnimeFile,
  useImportFromTelegram,
  useUpdateAnimeFile,
} from "./useAnimeFiles";
import { useTelegramUpload } from "./useTelegramUpload";
import {
  useTgLoginCode,
  useTgLoginPassword,
  useTgLoginStart,
  useTgLogout,
  useTgSaveConfig,
  useTgStatus,
  useTgThumb,
} from "./useTelegram";
import { useQueryClient } from "@tanstack/react-query";

function mutationError(...mutations) {
  const failed = mutations.find((m) => m.error);
  return failed ? String(failed.error) : "";
}

function uploadedAtSeconds(file) {
  const ms = Date.parse(file?.uploadedAt || "");
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
}

/* ==================== Panel koneksi / login ==================== */

function ConnectPanel({ status }) {
  const [apiId, setApiId] = useState("");
  const [apiHash, setApiHash] = useState("");
  const [phone, setPhone] = useState("+62");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState("");

  const saveConfig = useTgSaveConfig();
  const loginStart = useTgLoginStart();
  const loginCode = useTgLoginCode();
  const loginPassword = useTgLoginPassword();

  const errorMessage =
    localError ||
    mutationError(saveConfig, loginStart, loginCode, loginPassword);

  const stepLabel = {
    setup: "Langkah 1 · API ID",
    phone: "Langkah 1 · Nomor HP",
    code: "Langkah 2 · Kode OTP",
    password: "Langkah 3 · Password 2FA",
  }[status.needs];

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted">
            <KeyRound className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Hubungkan Telegram</h2>
            <p className="text-[11px] text-muted-foreground">
              Login sekali saja, sesi tersimpan di perangkat ini.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-border px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          {stepLabel}
        </span>
      </div>

      <div className="mt-4 space-y-2">
        {status.needs === "setup" && (
          <>
            <p className="text-xs text-muted-foreground">
              Buat aplikasi di{" "}
              <span className="font-mono text-foreground">my.telegram.org</span>{" "}
              → <em>API development tools</em>, lalu masukkan API ID dan API
              Hash di sini.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const id = Number(apiId.trim());
                if (!Number.isInteger(id) || id <= 0) {
                  setLocalError("API ID harus berupa angka valid.");
                  return;
                }
                if (!apiHash.trim()) {
                  setLocalError("API Hash wajib diisi.");
                  return;
                }
                setLocalError("");
                saveConfig.mutate({ apiId: id, apiHash: apiHash.trim() });
              }}
              className="space-y-2"
            >
              <FastInput
                placeholder="API ID (contoh: 1234567)"
                value={apiId}
                onValueChange={setApiId}
                debounceMs={0}
                inputMode="numeric"
                className="h-9 text-xs"
              />
              <FastInput
                placeholder="API Hash"
                value={apiHash}
                onValueChange={setApiHash}
                debounceMs={0}
                className="h-9 font-mono text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={saveConfig.isPending}
                className="gap-1.5"
              >
                {saveConfig.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Send className="size-3.5" />
                )}
                Simpan & Lanjut
              </Button>
            </form>
          </>
        )}

        {status.needs === "phone" && (
          <>
            <p className="text-xs text-muted-foreground">
              Masukkan nomor Telegram kamu (format internasional, contoh{" "}
              <span className="font-mono">+628123456789</span>). Telegram akan
              mengirim kode OTP.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!phone.trim()) return;
                loginStart.mutate({ phone: phone.trim() });
              }}
              className="flex gap-2"
            >
              <FastInput
                placeholder="+62..."
                value={phone}
                onValueChange={setPhone}
                debounceMs={0}
                inputMode="tel"
                className="h-9 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={loginStart.isPending}
                className="h-9 shrink-0 gap-1.5"
              >
                {loginStart.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Phone className="size-3.5" />
                )}
                Kirim kode
              </Button>
            </form>
          </>
        )}

        {status.needs === "code" && (
          <>
            <p className="text-xs text-muted-foreground">
              Masukkan kode yang dikirim Telegram (bisa lewat pesan aplikasi
              atau SMS).
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!code.trim()) return;
                loginCode.mutate({ code: code.trim() });
              }}
              className="flex gap-2"
            >
              <FastInput
                placeholder="Kode OTP (misal: 12345)"
                value={code}
                onValueChange={setCode}
                debounceMs={0}
                inputMode="numeric"
                className="h-9 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={loginCode.isPending}
                className="h-9 shrink-0 gap-1.5"
              >
                {loginCode.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Send className="size-3.5" />
                )}
                Verifikasi
              </Button>
            </form>
          </>
        )}

        {status.needs === "password" && (
          <>
            <p className="text-xs text-muted-foreground">
              Akun ini memakai verifikasi dua langkah (2FA).
              {status.passwordHint ? (
                <span className="text-foreground">
                  {" "}
                  Hint: <span className="font-mono">{status.passwordHint}</span>
                </span>
              ) : null}
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!password) return;
                loginPassword.mutate({ password });
              }}
              className="flex gap-2"
            >
              <FastInput
                type="password"
                placeholder="Password 2FA"
                value={password}
                onValueChange={setPassword}
                debounceMs={0}
                className="h-9 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={loginPassword.isPending}
                className="h-9 shrink-0 gap-1.5"
              >
                {loginPassword.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Lock className="size-3.5" />
                )}
                Masuk
              </Button>
            </form>
          </>
        )}

        {errorMessage && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}

/* ==================== Thumbnail dari Telegram ==================== */

/**
 * Thumbnail untuk file yang sudah tercatat di library lokal.
 * Unduhan baru dimulai saat kartu terlihat di layar.
 */
function FileThumb({
  file,
  className = "h-14 w-24",
  iconClassName = "size-4",
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const messageId = file?.telegramMessageId;

  useEffect(() => {
    const element = ref.current;
    if (!element || !messageId) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [messageId]);

  const thumb = useTgThumb(
    messageId,
    visible && Boolean(messageId),
    false,
    file?.source || "saved",
  );
  const Icon = file?.fileType === "image" ? ImageIcon : Film;

  return (
    <div
      ref={ref}
      title={thumb.error ? String(thumb.error) : undefined}
      className={`relative flex items-center justify-center overflow-hidden rounded-xl border border-border bg-muted ${className}`}
    >
      {thumb.data ? (
        <img src={thumb.data} alt="" className="size-full object-cover" />
      ) : thumb.isFetching ? (
        <Loader2 className={`${iconClassName} animate-spin text-muted-foreground`} />
      ) : (
        <Icon className={`${iconClassName} text-muted-foreground`} />
      )}
    </div>
  );
}

/* ==================== Level 1-3 ==================== */

function AnimeCard({ anime, onOpen, badge }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col gap-1.5 rounded-2xl border border-border bg-card p-2 text-left transition-colors hover:border-foreground/40"
    >
      <FileThumb
        file={anime.cover}
        className="aspect-video w-full"
        iconClassName="size-5"
      />
      <div className="min-w-0 px-0.5 pb-1">
        <p className="break-words text-xs font-semibold">{anime.title}</p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          {badge ? `${badge} · ` : ""}
          {anime.seasons.length} season · {anime.episodeCount} episode
        </p>
      </div>
    </button>
  );
}

function SourceFolderCard({
  source,
  animeCount,
  fileCount,
  totalSize,
  onOpen,
}) {
  const Icon = source === "gudang" ? HardDrive : Bookmark;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-foreground/40"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{SOURCE_LABELS[source]}</p>
        <p className="text-[10px] text-muted-foreground">
          {animeCount} anime · {fileCount} file · {formatBytes(totalSize)}
        </p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

function SeasonRow({ season, onOpen }) {
  const size = season.files.reduce(
    (sum, file) => sum + (file.fileSize || 0),
    0,
  );
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-foreground/40"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
        <Layers className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">Season {season.season}</p>
        <p className="text-[10px] text-muted-foreground">
          {season.files.length} episode · {formatBytes(size)}
        </p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

function EpisodeRow({ file, onOpen, onEdit }) {
  const canOpen = Boolean(file.telegramMessageId);
  return (
    <div className="flex w-full items-center gap-1 rounded-xl border border-border bg-card p-2">
      <button
        type="button"
        onClick={onOpen}
        disabled={!canOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-60"
      >
        <FileThumb file={file} className="h-14 w-24 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold">{episodeLabel(file)}</p>
          <p className="truncate text-[10px] text-muted-foreground">
            {file.fileNameAsli}
          </p>
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {formatBytes(file.fileSize)} · {formatDate(uploadedAtSeconds(file))}
          </p>
        </div>
        {canOpen &&
          (file.fileType === "image" ? (
            <ImageIcon className="size-4 shrink-0 text-muted-foreground" />
          ) : (
            <Play className="size-4 shrink-0 text-muted-foreground" />
          ))}
      </button>
      <button
        type="button"
        onClick={onEdit}
        aria-label="Edit metadata"
        className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Pencil className="size-3.5" />
      </button>
    </div>
  );
}

/* ==================== Edit metadata ==================== */

function EditFileDialog({ file, onClose }) {
  const [title, setTitle] = useState(file.animeTitle || "");
  const [season, setSeason] = useState(String(file.season ?? 1));
  const [episode, setEpisode] = useState(
    file.episode == null ? "" : String(file.episode),
  );
  const update = useUpdateAnimeFile();
  const remove = useDeleteAnimeFile();
  const busy = update.isPending || remove.isPending;
  const error = update.error || remove.error;

  const submit = (event) => {
    event.preventDefault();
    const payload = { id: file.id };

    const trimmed = title.trim();
    if (trimmed && trimmed !== file.animeTitle) payload.animeTitle = trimmed;

    const seasonNumber = Number.parseInt(season, 10);
    if (Number.isInteger(seasonNumber) && seasonNumber !== file.season) {
      payload.season = seasonNumber;
    }

    const episodeNumber = Number.parseInt(episode, 10);
    if (
      episode.trim() !== "" &&
      Number.isInteger(episodeNumber) &&
      episodeNumber !== file.episode
    ) {
      payload.episode = episodeNumber;
    }

    if (Object.keys(payload).length === 1) {
      onClose();
      return;
    }
    update.mutate(payload, { onSuccess: onClose });
  };

  const handleDelete = () => {
    const ok = window.confirm(
      "Hapus metadata ini dari library? File di Telegram tidak ikut terhapus.",
    );
    if (!ok) return;
    remove.mutate(file.id, { onSuccess: onClose });
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-3 rounded-2xl border border-border bg-card p-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">Edit metadata</h2>
            <p className="truncate text-[10px] text-muted-foreground">
              {file.fileNameAsli}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-full p-1 hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-muted-foreground">
            Judul anime
          </span>
          <FastInput
            value={title}
            onValueChange={setTitle}
            debounceMs={0}
            className="h-9 text-xs"
            placeholder="Naruto / Unsorted"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              Season
            </span>
            <FastInput
              value={season}
              onValueChange={setSeason}
              debounceMs={0}
              inputMode="numeric"
              className="h-9 text-xs"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-muted-foreground">
              Episode
            </span>
            <FastInput
              value={episode}
              onValueChange={setEpisode}
              debounceMs={0}
              inputMode="numeric"
              className="h-9 text-xs"
              placeholder="kosong = tidak diubah"
            />
          </label>
        </div>

        {error && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
            {String(error)}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDelete}
            disabled={busy}
            className="gap-1.5 text-destructive"
          >
            <Trash2 className="size-3.5" />
            Hapus
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={busy}
            >
              Batal
            </Button>
            <Button type="submit" size="sm" disabled={busy} className="gap-1.5">
              {update.isPending && <Loader2 className="size-3.5 animate-spin" />}
              Simpan
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

/* ==================== Pratinjau & riwayat ==================== */

function PhotoPreview({ file, onClose }) {
  const thumb = useTgThumb(
    file.telegramMessageId,
    true,
    true,
    file.source || "saved",
  );
  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-black/95">
      <div className="flex items-center justify-between gap-2 p-3 text-white">
        <p className="min-w-0 truncate text-xs">{file.fileNameAsli}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup pratinjau"
          className="rounded-full p-1.5 hover:bg-white/15"
        >
          <X className="size-4" />
        </button>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3"
      >
        {thumb.data ? (
          <img
            src={thumb.data}
            alt=""
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <Loader2 className="size-5 animate-spin text-white/60" />
        )}
      </button>
    </div>
  );
}

function timeAgo(timestamp) {
  if (!timestamp) return "";
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} hari lalu`;
  return new Date(timestamp).toLocaleDateString("id-ID");
}

function historyToVideo(entry) {
  return {
    messageId: entry.messageId,
    kind: entry.kind || "video",
    title: entry.title || `Video #${entry.messageId}`,
    duration: entry.duration || 0,
    size: entry.size || 0,
    mimeType: entry.mimeType || null,
    fileName: entry.fileName || null,
    source: entry.source || "saved",
  };
}

function HistoryRow({ entry, onOpen }) {
  const thumb = useTgThumb(entry.messageId, true, false, entry.source || "saved");
  const percent = entry.duration
    ? Math.min(100, Math.round(((entry.time || 0) / entry.duration) * 100))
    : 0;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-2 text-left transition-colors hover:border-foreground/40"
    >
      <div className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
        {thumb.data ? (
          <img src={thumb.data} alt="" className="size-full object-cover" />
        ) : (
          <Film className="size-4 text-muted-foreground" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">
          {entry.title || `Video #${entry.messageId}`}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
          {entry.finished ? (
            <span className="rounded bg-muted px-1 py-0.5 font-medium text-foreground">
              Selesai
            </span>
          ) : (
            <span>
              {percent}% · {formatDuration(entry.time || 0)}
            </span>
          )}
          <span>·</span>
          <span>{timeAgo(entry.updatedAt)}</span>
        </p>
        {!entry.finished && percent > 0 && (
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-foreground"
              style={{ width: `${percent}%` }}
            />
          </div>
        )}
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

/* ==================== Upload ke Gudang Pribadi ==================== */

function UploadPanel({ upload }) {
  if (upload.items.length === 0 && !upload.error) return null;

  const done = upload.items.filter((item) => item.status === "done").length;
  const failed = upload.items.filter((item) => item.status === "failed").length;

  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold">
          Unggah ke Gudang Pribadi
          <span className="ml-1.5 font-normal text-muted-foreground">
            {done + failed}/{upload.items.length} selesai · maks 2 GB/file
          </span>
        </p>
        {!upload.busy && (
          <button
            type="button"
            onClick={upload.clear}
            className="text-[11px] text-muted-foreground underline hover:text-foreground"
          >
            Bersihkan
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        {upload.items.map((item, index) => {
          const percent =
            item.total > 0
              ? Math.min(100, Math.round((item.uploaded / item.total) * 100))
              : item.status === "done"
                ? 100
                : 0;
          const label =
            item.status === "failed"
              ? "gagal"
              : item.status === "done"
                ? "selesai"
                : item.status === "queued"
                  ? "menunggu"
                  : item.total > 0
                    ? `${formatBytes(item.uploaded)} / ${formatBytes(item.total)}`
                    : "mengunggah...";
          return (
            <div key={`${item.fileName}-${index}`} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="truncate">{item.fileName}</span>
                <span
                  className={`shrink-0 ${item.status === "failed" ? "text-destructive" : "text-muted-foreground"}`}
                >
                  {label}
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${item.status === "failed" ? "bg-destructive" : "bg-foreground"}`}
                  style={{ width: `${percent}%` }}
                />
              </div>
              {item.error && (
                <p className="text-[10px] text-destructive">{item.error}</p>
              )}
            </div>
          );
        })}
      </div>

      {upload.error && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
          {upload.error}
        </p>
      )}
    </div>
  );
}

/* ==================== Library ==================== */

function LibraryView({ status }) {
  const filesQuery = useAnimeFiles();
  const importFiles = useImportFromTelegram();
  const upload = useTelegramUpload();
  const logout = useTgLogout();
  const queryClient = useQueryClient();

  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("library");
  const [path, setPath] = useState({
    source: null,
    animeTitle: null,
    season: null,
  });
  const [player, setPlayer] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [editingFile, setEditingFile] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [historyList, setHistoryList] = useState(() => getHistory());
  const [historyPlayerIndex, setHistoryPlayerIndex] = useState(null);

  const refreshHistory = () => setHistoryList(getHistory());

  const files = useMemo(() => filesQuery.data ?? [], [filesQuery.data]);
  const bySource = useMemo(() => {
    const map = { saved: [], gudang: [] };
    for (const file of files) {
      (map[file.source] ?? map.saved).push(file);
    }
    return map;
  }, [files]);
  const groupedBySource = useMemo(
    () => ({
      saved: groupAnimeFiles(bySource.saved),
      gudang: groupAnimeFiles(bySource.gudang),
    }),
    [bySource],
  );
  const allAnime = useMemo(
    () =>
      SOURCE_ORDER.flatMap((source) =>
        groupedBySource[source].map((anime) => ({ source, anime })),
      ),
    [groupedBySource],
  );

  const search = query.trim().toLowerCase();
  const searchResults = useMemo(
    () =>
      search
        ? allAnime.filter(({ anime }) =>
            anime.title.toLowerCase().includes(search),
          )
        : [],
    [allAnime, search],
  );

  const sourceList = path.source ? (groupedBySource[path.source] ?? []) : [];
  const selectedAnime = path.animeTitle
    ? (sourceList.find((anime) => anime.title === path.animeTitle) ?? null)
    : null;
  const selectedSeason =
    selectedAnime && path.season != null
      ? (selectedAnime.seasons.find(
          (season) => season.season === path.season,
        ) ?? null)
      : null;

  const totalSize = files.reduce((sum, file) => sum + (file.fileSize || 0), 0);

  const goRoot = () =>
    setPath({ source: null, animeTitle: null, season: null });
  const openSource = (source) => {
    setQuery("");
    setPath({ source, animeTitle: null, season: null });
  };
  const openAnime = (source, title) => {
    setQuery("");
    setPath({ source, animeTitle: title, season: null });
  };

  const openFile = (file) => {
    if (!file.telegramMessageId) return;
    if (file.fileType === "image") {
      setPhotoFile(file);
      return;
    }
    if (file.fileType !== "video" && file.fileType !== "audio") return;
    const list = playableFiles(selectedSeason?.files ?? []);
    const index = list.findIndex((item) => item.id === file.id);
    setPlayer({ list, index: index < 0 ? 0 : index });
  };

  const displayName =
    [status.firstName, status.lastName].filter(Boolean).join(" ") ||
    status.username ||
    "Telegram";

  const stats = [
    { label: "Anime", value: String(allAnime.length) },
    { label: "File", value: String(files.length) },
    { label: "Total Ukuran", value: formatBytes(totalSize) },
  ];

  const runImport = (source) =>
    importFiles.mutate(
      { source },
      { onSuccess: (result) => setImportResult(result) },
    );

  const importButton = (source, className = "") => (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => runImport(source)}
      disabled={importFiles.isPending}
      className={`gap-1.5 text-[11px] ${className}`}
    >
      {importFiles.isPending ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <UploadCloud className="size-3.5" />
      )}
      Impor dari Telegram
    </Button>
  );

  return (
    <>
      {/* Akun terhubung */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{displayName}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {status.username ? `@${status.username} · ` : ""}MTProto
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          className="h-7 shrink-0 gap-1 text-[11px]"
        >
          {logout.isPending ? (
            <Loader2 className="size-3 animate-spin" />
          ) : (
            <LogOut className="size-3" />
          )}
          Logout
        </Button>
      </div>

      {/* Statistik */}
      <div className="grid grid-cols-3 gap-2">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-border bg-card px-3.5 py-3"
          >
            <p className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
              {stat.label}
            </p>
            <p className="mt-1 truncate text-sm font-bold tabular-nums">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <FastInput
            placeholder="Cari judul anime..."
            value={query}
            onValueChange={(value) => {
              setQuery(value);
              setPath({ source: null, animeTitle: null, season: null });
            }}
            debounceMs={0}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <button
          type="button"
          aria-label="Muat ulang library"
          onClick={() =>
            queryClient.invalidateQueries({ queryKey: animeKeys.all })
          }
          className="flex size-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <RefreshCw
            className={`size-3.5 ${filesQuery.isFetching ? "animate-spin" : ""}`}
          />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          {[
            { id: "library", label: "Library" },
            { id: "history", label: "Riwayat" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={tab === item.id}
              onClick={() => {
                setTab(item.id);
                if (item.id === "history") refreshHistory();
              }}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                tab === item.id
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {path.source && tab === "library" && importButton(path.source, "h-8")}
          <Button
            type="button"
            size="sm"
            onClick={upload.pickAndUpload}
            disabled={upload.busy || importFiles.isPending}
            className="h-8 gap-1.5 text-[11px]"
          >
            {upload.busy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Upload className="size-3.5" />
            )}
            Unggah
          </Button>
        </div>
      </div>

      <UploadPanel upload={upload} />

      {importResult && !importFiles.isPending && (
        <p className="text-[11px] text-muted-foreground">
          Impor selesai: {importResult.imported} baru,{" "}
          {importResult.existing} sudah ada
          {importResult.failed ? `, ${importResult.failed} gagal` : ""}.
        </p>
      )}
      {importFiles.error && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
          Gagal impor: {String(importFiles.error)}
        </p>
      )}

      {/* Breadcrumb */}
      {tab === "library" && !search && path.source && (
        <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
          <button
            type="button"
            onClick={goRoot}
            className="rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
          >
            Library
          </button>
          <ChevronRight className="size-3 shrink-0" />
          <button
            type="button"
            onClick={() => openSource(path.source)}
            className="rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
          >
            {SOURCE_LABELS[path.source]}
          </button>
          {selectedAnime && (
            <>
              <ChevronRight className="size-3 shrink-0" />
              <button
                type="button"
                onClick={() => openAnime(path.source, selectedAnime.title)}
                className="max-w-40 truncate rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
              >
                {selectedAnime.title}
              </button>
            </>
          )}
          {selectedSeason && (
            <>
              <ChevronRight className="size-3 shrink-0" />
              <span className="px-1 py-0.5">
                Season {selectedSeason.season}
              </span>
            </>
          )}
        </div>
      )}

      {/* Konten */}
      {tab === "history" ? (
        historyList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-14 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-muted">
              <Clock className="size-6" />
            </div>
            <h2 className="mt-4 text-sm font-semibold">Belum ada riwayat</h2>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
              Video yang kamu buka akan tercatat di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{historyList.length} video pernah ditonton</span>
              <button
                type="button"
                onClick={() => {
                  clearAllProgress();
                  refreshHistory();
                }}
                className="underline hover:text-foreground"
              >
                Hapus riwayat
              </button>
            </div>
            {historyList.map((entry, index) => (
              <HistoryRow
                key={entry.messageId}
                entry={entry}
                onOpen={() => setHistoryPlayerIndex(index)}
              />
            ))}
          </div>
        )
      ) : filesQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-14 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Memuat library...
        </div>
      ) : filesQuery.isError ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center text-xs text-muted-foreground">
          Gagal memuat library: {String(filesQuery.error)}
        </div>
      ) : search ? (
        searchResults.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center text-xs text-muted-foreground">
            Tidak ada anime yang cocok dengan "{query.trim()}".
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {searchResults.map(({ source, anime }) => (
              <AnimeCard
                key={`${source}:${anime.title}`}
                anime={anime}
                badge={SOURCE_LABELS[source]}
                onOpen={() => openAnime(source, anime.title)}
              />
            ))}
          </div>
        )
      ) : !path.source ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SOURCE_ORDER.map((source) => (
            <SourceFolderCard
              key={source}
              source={source}
              animeCount={groupedBySource[source].length}
              fileCount={bySource[source].length}
              totalSize={bySource[source].reduce(
                (sum, file) => sum + (file.fileSize || 0),
                0,
              )}
              onOpen={() => openSource(source)}
            />
          ))}
        </div>
      ) : selectedSeason ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              {selectedSeason.files.length} file · Season{" "}
              {selectedSeason.season}
            </span>
          </div>
          {selectedSeason.files.map((file) => (
            <EpisodeRow
              key={file.id}
              file={file}
              onOpen={() => openFile(file)}
              onEdit={() => setEditingFile(file)}
            />
          ))}
        </div>
      ) : selectedAnime ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {selectedAnime.seasons.map((season) => (
            <SeasonRow
              key={season.season}
              season={season}
              onOpen={() =>
                setPath({
                  source: path.source,
                  animeTitle: selectedAnime.title,
                  season: season.season,
                })
              }
            />
          ))}
        </div>
      ) : sourceList.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-14 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-muted">
            <FolderOpen className="size-6" />
          </div>
          <h2 className="mt-4 text-sm font-semibold">
            {SOURCE_LABELS[path.source]} masih kosong
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
            Impor file yang sudah ada di{" "}
            {path.source === "gudang"
              ? "channel Gudang Pribadi"
              : "Saved Messages"}
            , atau unggah file baru.
          </p>
          <div className="mt-4 flex justify-center">
            {importButton(path.source)}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {sourceList.map((anime) => (
            <AnimeCard
              key={anime.title}
              anime={anime}
              onOpen={() => openAnime(path.source, anime.title)}
            />
          ))}
        </div>
      )}

      {player && player.list[player.index] && (
        <VideoPlayer
          video={fileToVideo(player.list[player.index])}
          hasPrev={player.index > 0}
          hasNext={player.index < player.list.length - 1}
          onPrev={() =>
            setPlayer((current) => ({
              ...current,
              index: Math.max(0, current.index - 1),
            }))
          }
          onNext={() =>
            setPlayer((current) => ({
              ...current,
              index: Math.min(current.list.length - 1, current.index + 1),
            }))
          }
          onClose={() => {
            setPlayer(null);
            refreshHistory();
          }}
        />
      )}

      {historyPlayerIndex !== null && historyList[historyPlayerIndex] && (
        <VideoPlayer
          video={historyToVideo(historyList[historyPlayerIndex])}
          hasPrev={historyPlayerIndex > 0}
          hasNext={historyPlayerIndex < historyList.length - 1}
          onPrev={() =>
            setHistoryPlayerIndex((index) => Math.max(0, index - 1))
          }
          onNext={() =>
            setHistoryPlayerIndex((index) =>
              Math.min(historyList.length - 1, index + 1),
            )
          }
          onClose={() => {
            setHistoryPlayerIndex(null);
            refreshHistory();
          }}
        />
      )}

      {photoFile && (
        <PhotoPreview file={photoFile} onClose={() => setPhotoFile(null)} />
      )}

      {editingFile && (
        <EditFileDialog
          file={editingFile}
          onClose={() => setEditingFile(null)}
        />
      )}
    </>
  );
}

/* ==================== Halaman ==================== */

export default function AnimePage() {
  const statusQuery = useTgStatus();
  const status = statusQuery.data;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Media Library
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Telegram</h1>
        <p className="text-xs text-muted-foreground">
          Kelola koleksi anime dari Saved Messages Telegram.
        </p>
      </div>

      {statusQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-14 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Memeriksa sesi Telegram...
        </div>
      ) : statusQuery.isError ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center text-xs text-muted-foreground">
          Gagal memeriksa status Telegram: {String(statusQuery.error)}
          <div className="mt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => statusQuery.refetch()}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className="size-3.5" />
              Coba lagi
            </Button>
          </div>
        </div>
      ) : status?.authorized ? (
        <LibraryView status={status} />
      ) : (
        <ConnectPanel status={status} />
      )}
    </div>
  );
}
