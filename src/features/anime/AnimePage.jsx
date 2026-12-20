import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Clock,
  FileText,
  Film,
  FolderOpen,
  Image,
  KeyRound,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  LogOut,
  Music,
  Phone,
  RefreshCw,
  Search,
  Send,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { FastInput } from "@/components/ui/fast-input";
import VideoPlayer from "./VideoPlayer";
import { formatBytes, formatDate, formatDuration } from "./format";
import {
  buildFolderTree,
  collectItems,
  countItems,
  folderLabel,
  getNode,
} from "./folders";
import { clearAllProgress, getHistory } from "./progress";
import {
  useTgLoginCode,
  useTgLoginPassword,
  useTgLoginStart,
  useTgLogout,
  useTgMedia,
  useTgSaveConfig,
  useTgStatus,
  useTgThumb,
} from "./useTelegram";
import { useQueryClient } from "@tanstack/react-query";
import { tgKeys } from "./useTelegram";

const TYPE_ICONS = {
  "@photo": Image,
  "@video": Film,
  "@audio": Music,
  "@document": FileText,
};

function mutationError(...mutations) {
  const failed = mutations.find((m) => m.error);
  return failed ? String(failed.error) : "";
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

/* ==================== Thumbnail video ==================== */

function VideoThumb({ video, className = "aspect-video" }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || !video.hasThumb) return undefined;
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
  }, [video.hasThumb]);

  const thumb = useTgThumb(video.messageId, visible && video.hasThumb);

  return (
    <div
      ref={ref}
      title={thumb.error ? String(thumb.error) : undefined}
      className={`relative flex items-center justify-center overflow-hidden rounded-xl border border-border bg-muted ${className}`}
    >
      {thumb.data ? (
        <img src={thumb.data} alt="" className="size-full object-cover" />
      ) : thumb.isFetching ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      ) : (
        <Film className="size-5 text-muted-foreground" />
      )}
      {video.duration > 0 && (
        <span className="absolute bottom-1.5 right-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-medium tabular-nums">
          {formatDuration(video.duration)}
        </span>
      )}
    </div>
  );
}

/* ==================== Library ==================== */

function VideoCard({ video, onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col gap-1.5 rounded-2xl border border-border bg-card p-2 text-left transition-colors hover:border-foreground/40"
    >
      <VideoThumb video={video} />
      <div className="min-w-0 px-0.5 pb-1">
        <p className="break-words text-xs font-semibold">{video.title}</p>
        <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground">
          <span>{formatBytes(video.size)}</span>
          <span>·</span>
          <span>{formatDate(video.date)}</span>
        </p>
      </div>
    </button>
  );
}

function VideoRow({ video, onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-2 text-left transition-colors hover:border-foreground/40"
    >
      <VideoThumb video={video} className="h-14 w-24 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{video.title}</p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          {formatBytes(video.size)} · {formatDate(video.date)}
          {video.mimeType ? ` · ${video.mimeType}` : ""}
        </p>
      </div>
      {video.duration > 0 && (
        <span className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
          {formatDuration(video.duration)}
        </span>
      )}
    </button>
  );
}

function FolderCard({ node, onOpen }) {
  const segment = node.path[node.path.length - 1];
  const Icon = TYPE_ICONS[segment] || FolderOpen;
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
        <p className="truncate text-xs font-semibold">{folderLabel(segment)}</p>
        <p className="text-[10px] text-muted-foreground">
          {countItems(node)} item
        </p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

function PhotoPreview({ item, onClose }) {
  const thumb = useTgThumb(item.messageId, true, true);
  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-black/95">
      <div className="flex items-center justify-between gap-2 p-3 text-white">
        <p className="min-w-0 truncate text-xs">{item.title}</p>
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
  };
}

function HistoryRow({ entry, onOpen }) {
  const thumb = useTgThumb(entry.messageId, true);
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

function LibraryView({ status }) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState("grid");
  const [playerIndex, setPlayerIndex] = useState(null);
  const [photoIndex, setPhotoIndex] = useState(null);
  const [folderPath, setFolderPath] = useState([]);
  const [historyList, setHistoryList] = useState(() => getHistory());
  const [historyPlayerIndex, setHistoryPlayerIndex] = useState(null);
  const mediaQuery = useTgMedia(true);
  const logout = useTgLogout();
  const queryClient = useQueryClient();

  const refreshHistory = () => setHistoryList(getHistory());

  const items = useMemo(
    () => (mediaQuery.data?.pages ?? []).flatMap((page) => page.items),
    [mediaQuery.data],
  );

  const root = useMemo(() => buildFolderTree(items), [items]);
  const node = useMemo(() => getNode(root, folderPath), [root, folderPath]);
  const isHistoryView = folderPath[0] === "@history";

  const search = query.trim().toLowerCase();
  const displayItems = useMemo(() => {
    const list = search ? collectItems(node) : (node?.items ?? []);
    if (!search) return list;
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(search) ||
        (item.fileName || "").toLowerCase().includes(search),
    );
  }, [node, search]);

  const subfolders = useMemo(
    () => (!node || search ? [] : [...node.children.values()]),
    [node, search],
  );

  // Hanya video/audio yang bisa dibuka di player.
  const playableIndexes = useMemo(
    () =>
      displayItems
        .map((item, index) => ({ item, index }))
        .filter(({ item }) => item.kind === "video" || item.kind === "audio")
        .map(({ index }) => index),
    [displayItems],
  );
  const prevPlayable =
    playerIndex === null
      ? null
      : (playableIndexes.filter((index) => index < playerIndex).slice(-1)[0] ??
        null);
  const nextPlayable =
    playerIndex === null
      ? null
      : (playableIndexes.find((index) => index > playerIndex) ?? null);

  const openItem = (index) => {
    const item = displayItems[index];
    if (!item) return;
    if (item.kind === "video" || item.kind === "audio") {
      setPlayerIndex(index);
    } else if (item.kind === "photo") {
      setPhotoIndex(index);
    }
  };

  const openFolder = (path) => {
    setFolderPath(path);
    setQuery("");
    setPlayerIndex(null);
    setPhotoIndex(null);
    setHistoryPlayerIndex(null);
    refreshHistory();
  };

  const totalSize = items.reduce((sum, item) => sum + (item.size || 0), 0);
  const displayName =
    [status.firstName, status.lastName].filter(Boolean).join(" ") ||
    status.username ||
    "Telegram";

  const stats = [
    { label: "Media Dimuat", value: String(items.length) },
    { label: "Total Ukuran", value: formatBytes(totalSize) },
    { label: "Sumber", value: "Telegram" },
  ];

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
              {status.username ? `@${status.username} · ` : ""}Saved Messages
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

      {/* Statistik ala Google Drive */}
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
            placeholder="Cari judul, nama file, atau tag..."
            value={query}
            onValueChange={setQuery}
            debounceMs={0}
            className="h-9 pl-8 text-xs"
          />
        </div>

        <button
          type="button"
          aria-label="Muat ulang daftar media"
          onClick={() =>
            queryClient.invalidateQueries({ queryKey: tgKeys.media })
          }
          className="flex size-9 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <RefreshCw
            className={`size-3.5 ${mediaQuery.isFetching ? "animate-spin" : ""}`}
          />
        </button>

        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          {[
            { id: "grid", label: "Tampilan grid", icon: LayoutGrid },
            { id: "list", label: "Tampilan daftar", icon: List },
          ].map((mode) => {
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                type="button"
                aria-label={mode.label}
                aria-pressed={view === mode.id}
                onClick={() => setView(mode.id)}
                className={`flex size-7 items-center justify-center rounded-lg ${
                  view === mode.id
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="size-3.5" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Breadcrumb folder */}
      {folderPath.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
          <button
            type="button"
            onClick={() => openFolder([])}
            className="rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
          >
            Library
          </button>
          {folderPath.map((segment, index) => (
            <Fragment key={folderPath.slice(0, index + 1).join("/")}>
              <ChevronRight className="size-3 shrink-0" />
              <button
                type="button"
                onClick={() => openFolder(folderPath.slice(0, index + 1))}
                className="max-w-40 truncate rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
              >
                {segment === "@history" ? "Riwayat" : folderLabel(segment)}
              </button>
            </Fragment>
          ))}
        </div>
      )}

      {/* Subfolder */}
      {(subfolders.length > 0 || (!search && folderPath.length === 0)) && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {!search && folderPath.length === 0 && (
            <button
              type="button"
              onClick={() => openFolder(["@history"])}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left transition-colors hover:border-foreground/40"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
                <Clock className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">
                  Riwayat Tontonan
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {historyList.length} video
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          )}
          {subfolders.map((child) => (
            <FolderCard
              key={child.path.join("/")}
              node={child}
              onOpen={() => openFolder(child.path)}
            />
          ))}
        </div>
      )}

      {/* Konten */}
      {isHistoryView ? (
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
      ) : mediaQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-14 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Mengambil media dari Telegram...
        </div>
      ) : mediaQuery.isError ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center text-xs text-muted-foreground">
          Gagal mengambil daftar media: {String(mediaQuery.error)}
        </div>
      ) : displayItems.length === 0 && subfolders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-14 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-muted">
            <Film className="size-6" />
          </div>
          <h2 className="mt-4 text-sm font-semibold">
            {search
              ? "Tidak ada media yang cocok"
              : folderPath.length > 0
                ? "Folder kosong"
                : "Belum ada media"}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
            {search
              ? "Coba kata kunci lain."
              : folderPath.length > 0
                ? "Belum ada item di folder ini."
                : "Kirim gambar/video ke Saved Messages di Telegram, lalu tekan muat ulang."}
          </p>
        </div>
      ) : displayItems.length > 0 ? (
        <div
          className={
            view === "grid"
              ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
              : "space-y-2"
          }
        >
          {displayItems.map((video, index) =>
            view === "grid" ? (
              <VideoCard
                key={video.messageId}
                video={video}
                onOpen={() => openItem(index)}
              />
            ) : (
              <VideoRow
                key={video.messageId}
                video={video}
                onOpen={() => openItem(index)}
              />
            ),
          )}
        </div>
      ) : null}

      {mediaQuery.hasNextPage && !search && !isHistoryView && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => mediaQuery.fetchNextPage()}
            disabled={mediaQuery.isFetchingNextPage}
            className="gap-1.5 text-xs"
          >
            {mediaQuery.isFetchingNextPage ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : null}
            Muat lebih banyak
          </Button>
        </div>
      )}

      {playerIndex !== null && displayItems[playerIndex] && (
        <VideoPlayer
          video={displayItems[playerIndex]}
          hasPrev={prevPlayable !== null}
          hasNext={nextPlayable !== null}
          onPrev={() => prevPlayable !== null && setPlayerIndex(prevPlayable)}
          onNext={() => nextPlayable !== null && setPlayerIndex(nextPlayable)}
          onClose={() => {
            setPlayerIndex(null);
            refreshHistory();
          }}
        />
      )}

      {historyPlayerIndex !== null && historyList[historyPlayerIndex] && (
        <VideoPlayer
          video={historyToVideo(historyList[historyPlayerIndex])}
          hasPrev={historyPlayerIndex > 0}
          hasNext={historyPlayerIndex < historyList.length - 1}
          onPrev={() => setHistoryPlayerIndex((index) => Math.max(0, index - 1))}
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

      {photoIndex !== null && displayItems[photoIndex] && (
        <PhotoPreview
          item={displayItems[photoIndex]}
          onClose={() => setPhotoIndex(null)}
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
        <h1 className="text-2xl font-bold tracking-tight">Anime</h1>
        <p className="text-xs text-muted-foreground">
          Streaming video langsung dari penyimpanan Telegram pribadimu.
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
