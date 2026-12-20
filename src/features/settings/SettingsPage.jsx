import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileJson,
  FolderOpen,
  Info,
  Laptop,
  Layers,
  Loader2,
  RefreshCw,
  Send,
  Smartphone,
  Upload,
  Wifi,
} from "lucide-react";

import { api } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import SocialAccountsSection from "@/features/social/SocialAccountsSection";
import { animeKeys, useAnimeFiles } from "@/features/anime/useAnimeFiles";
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

// Android file picker membutuhkan "*/*" agar .json tidak diblokir.
// Di Linux (WebKitGTK/GTK) filter MIME "*/*" justru menyembunyikan file,
// jadi pakai ekstensi + mime json.
const IS_ANDROID =
  typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

function buildFilename() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `daily-tracker-backup-${y}${m}${d}-${hh}${mm}.json`;
}

function validateBackupShape(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("Format file tidak valid (bukan objek JSON).");
  }

  // Mendukung struktur { app, version, exported_at, data: { ... } } atau langsung { tasks, schedules, ... }
  const data = raw.data && typeof raw.data === "object" ? raw.data : raw;

  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const schedules = Array.isArray(data.schedules) ? data.schedules : [];
  const finance_accounts = Array.isArray(data.finance_accounts)
    ? data.finance_accounts
    : [];
  const finance_transactions = Array.isArray(data.finance_transactions)
    ? data.finance_transactions
    : [];
  const anime_files = Array.isArray(data.anime_files) ? data.anime_files : [];

  const total =
    tasks.length +
    schedules.length +
    finance_accounts.length +
    finance_transactions.length +
    anime_files.length;

  if (
    total === 0 &&
    !Array.isArray(data.tasks) &&
    !Array.isArray(data.schedules) &&
    !Array.isArray(data.finance_accounts) &&
    !Array.isArray(data.finance_transactions) &&
    !Array.isArray(data.anime_files)
  ) {
    throw new Error(
      "File JSON tidak memiliki struktur data Daily Tracker yang dikenali.",
    );
  }

  return {
    normalized: {
      app: typeof raw.app === "string" ? raw.app : "daily-tracker",
      version: typeof raw.version === "number" ? raw.version : 1,
      exported_at:
        typeof raw.exported_at === "string"
          ? raw.exported_at
          : new Date().toISOString(),
      data: {
        tasks,
        schedules,
        finance_accounts,
        finance_transactions,
        anime_files,
      },
    },
    counts: {
      tasks: tasks.length,
      schedules: schedules.length,
      finance_accounts: finance_accounts.length,
      finance_transactions: finance_transactions.length,
      anime_files: anime_files.length,
    },
  };
}

function formatStorage(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** i;
  return `${value >= 100 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

function VideoCacheCard() {
  const [size, setSize] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const refresh = async () => {
    try {
      setSize(await invoke("tg_video_cache_size"));
    } catch (err) {
      setNote(String(err));
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const clear = async () => {
    setBusy(true);
    setNote("");
    try {
      const freed = await invoke("tg_clear_video_cache");
      setSize(0);
      setNote(`Cache dibersihkan: ${formatStorage(freed)} dibebaskan.`);
    } catch (err) {
      setNote(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="md:col-span-12 rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted">
            <Database className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Cache Video Anime</h2>
            <p className="text-[11px] text-muted-foreground">
              Chunk video hasil streaming disimpan sementara di perangkat (maks.
              2 GB, yang tertua dibuang otomatis).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-border bg-muted/50 px-2.5 py-1 text-xs font-semibold tabular-nums">
            {size === null ? "..." : formatStorage(size)}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={clear}
            disabled={busy || size === 0}
            className="h-8 gap-1.5 text-xs"
          >
            {busy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Bersihkan
          </Button>
        </div>
      </div>
      {note && (
        <p className="mt-3 text-[11px] text-muted-foreground">{note}</p>
      )}
    </section>
  );
}

function AnimeDatabaseCard() {
  const filesQuery = useAnimeFiles();
  const queryClient = useQueryClient();
  const [importing, setImporting] = useState(false);
  const [note, setNote] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const files = filesQuery.data || [];
  const totalSize = files.reduce((sum, file) => sum + (file.file_size || 0), 0);

  const importFromTelegram = async () => {
    setImporting(true);
    setNote("");
    try {
      let offsetId = null;
      let scanned = 0;
      let processed = 0;
      // Maks 20 halaman × 60 pesan, atau 200 file per klik.
      for (let page = 0; page < 20 && processed < 200; page += 1) {
        const res = await invoke("tg_list_media", { offsetId, limit: 60 });
        for (const item of res.items) {
          if (item.kind === "photo") continue;
          if (processed >= 200) break;
          await api.post("/anime", {
            source: "saved",
            telegramMessageId: item.messageId,
            fileNameAsli: item.fileName || item.title,
            fileType:
              item.kind === "video"
                ? "video"
                : item.kind === "audio"
                  ? "audio"
                  : "document",
            fileSize: item.size,
            uploadedAt: new Date((item.date || 0) * 1000).toISOString(),
          });
          processed += 1;
        }
        scanned += res.items.length;
        offsetId = res.nextOffset;
        if (!offsetId) break;
      }
      setNote(
        `${processed} file didaftarkan dari ${scanned} pesan Telegram (duplikat otomatis dilewati).`,
      );
      await queryClient.invalidateQueries({ queryKey: animeKeys.all });
    } catch (err) {
      const serverMsg =
        typeof err?.response?.data === "string"
          ? err.response.data
          : err?.message;
      setNote(String(serverMsg || err));
    } finally {
      setImporting(false);
    }
  };

  const clearAll = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    setNote("");
    try {
      await api.delete("/anime");
      await queryClient.invalidateQueries({ queryKey: animeKeys.all });
      setNote("Semua data manajemen anime dihapus dari database.");
    } catch (err) {
      setNote(String(err?.message || err));
    }
  };

  return (
    <section className="md:col-span-12 rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted">
            <Layers className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Database Anime</h2>
            <p className="text-[11px] text-muted-foreground">
              Manajemen file anime di SQLite lokal. Ikut tersimpan saat export
              dan dipulihkan saat import backup.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-border bg-muted/50 px-2.5 py-1 text-xs font-semibold tabular-nums">
            {filesQuery.isLoading
              ? "..."
              : `${files.length} file · ${formatStorage(totalSize)}`}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={importFromTelegram}
            disabled={importing}
            className="h-8 gap-1.5 text-xs"
          >
            {importing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            Impor dari Telegram
          </Button>
          <Button
            type="button"
            variant={confirmClear ? "destructive" : "outline"}
            size="sm"
            onClick={clearAll}
            className="h-8 gap-1.5 text-xs"
          >
            <AlertTriangle className="size-3.5" />
            {confirmClear ? "Yakin? Klik lagi" : "Hapus semua"}
          </Button>
        </div>
      </div>
      {note && (
        <p className="mt-3 text-[11px] text-muted-foreground">{note}</p>
      )}
    </section>
  );
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMode, setImportMode] = useState("merge"); // "merge" | "replace"
  const [parsedFile, setParsedFile] = useState(null);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [savedFiles, setSavedFiles] = useState([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);

  // { type: "success" | "error", text: string, savedPath?: string }
  const [feedback, setFeedback] = useState(null);

  // Sinkronisasi Backup via Local Share
  const [selfInfo, setSelfInfo] = useState(null);
  const [peers, setPeers] = useState([]);
  const [selectedPeerId, setSelectedPeerId] = useState("");
  const [sendingBackup, setSendingBackup] = useState(false);

  const loadSharePeers = async () => {
    try {
      const [info, peerList] = await Promise.all([
        invoke("get_share_info"),
        invoke("get_discovered_peers"),
      ]);
      setSelfInfo(info);
      const list = Array.isArray(peerList) ? peerList : [];
      setPeers(list);
      if (list.length > 0 && !list.some((p) => p.device_id === selectedPeerId)) {
        setSelectedPeerId(list[0].device_id);
      }
    } catch {
      // Tidak sedang berjalan di runtime Tauri
    }
  };

  useEffect(() => {
    loadSharePeers();
    let unlisten;
    const setup = async () => {
      try {
        unlisten = await listen("local-share://peers-updated", (event) => {
          const next = Array.isArray(event.payload) ? event.payload : [];
          setPeers(next);
          if (next.length > 0) {
            setSelectedPeerId((prev) =>
              prev && next.some((p) => p.device_id === prev)
                ? prev
                : next[0].device_id,
            );
          }
        });
      } catch {
        // ignore outside Tauri
      }
    };
    setup();
    return () => unlisten?.();
  }, []);

  const selectedPeer = peers.find((p) => p.device_id === selectedPeerId) || null;

  const handleSendBackupToPeer = async () => {
    if (!selectedPeer) return;
    setFeedback(null);
    setSendingBackup(true);
    try {
      const { data } = await api.get("/backup/export");
      const jsonText = JSON.stringify(data, null, 2);
      const filename = buildFilename();
      const blob = new Blob([jsonText], { type: "application/json" });

      const url = `http://${selectedPeer.ip}:${selectedPeer.http_port}/upload`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "x-file-name": encodeURIComponent(filename),
          "x-file-size": String(blob.size),
          "x-sender-name": selfInfo?.device_name || "Daily Tracker",
        },
        body: blob,
      });

      if (!res.ok) {
        throw new Error(`Upload gagal (HTTP ${res.status}).`);
      }

      const counts = data?.data || {};
      setFeedback({
        type: "success",
        text: `Backup "${filename}" berhasil dikirim ke ${selectedPeer.device_name} (${counts.tasks?.length || 0} Todo, ${counts.schedules?.length || 0} Schedule, ${counts.finance_accounts?.length || 0} Akun, ${counts.finance_transactions?.length || 0} Transaksi, ${counts.anime_files?.length || 0} Anime).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err?.message ||
          `Gagal mengirim backup ke ${selectedPeer.device_name}. Pastikan aplikasi Daily Tracker terbuka di perangkat tujuan pada Wi-Fi yang sama.`,
      });
    } finally {
      setSendingBackup(false);
    }
  };

  const refreshSavedFiles = async () => {
    setLoadingFiles(true);
    try {
      const { data } = await api.get("/backup/list-files");
      setSavedFiles(Array.isArray(data) ? data : []);
    } catch {
      // Abaikan jika gagal membaca daftar file folder Download
    } finally {
      setLoadingFiles(false);
    }
  };

  useEffect(() => {
    refreshSavedFiles();
  }, []);

  const handleCopyPath = async (pathText) => {
    if (!pathText) return;
    try {
      await navigator.clipboard.writeText(pathText);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 2000);
    } catch {
      // Fallback jika clipboard API dibatasi WebView
    }
  };

  const handleExport = async () => {
    setFeedback(null);
    setCopiedPath(false);
    setExporting(true);
    try {
      const { data } = await api.get("/backup/export");
      const jsonText = JSON.stringify(data, null, 2);
      const filename = buildFilename();

      // Simpan langsung melalui backend Rust ke folder Download (/storage/emulated/0/Download di Android, ~/Downloads di Linux/Windows)
      const { data: saved } = await api.post("/backup/save-file", {
        filename,
        content: jsonText,
      });

      const counts = data?.data || {};
      setFeedback({
        type: "success",
        text: `Berhasil export ${saved.filename} (${counts.tasks?.length || 0} Todo, ${counts.schedules?.length || 0} Schedule, ${counts.finance_accounts?.length || 0} Akun, ${counts.finance_transactions?.length || 0} Transaksi, ${counts.anime_files?.length || 0} Anime).`,
        savedPath: saved.path,
      });

      refreshSavedFiles();
    } catch (err) {
      const serverMsg =
        typeof err?.response?.data === "string"
          ? err.response.data
          : err?.response?.data?.message;
      setFeedback({
        type: "error",
        text:
          serverMsg ||
          err?.message ||
          "Gagal mengekspor data ke folder Download.",
      });
    } finally {
      setExporting(false);
    }
  };

  const parseJsonContent = (text, fileName) => {
    const json = JSON.parse(text);
    const { normalized, counts } = validateBackupShape(json);
    setParsedFile({
      fileName,
      exportedAt: normalized.exported_at,
      backup: normalized,
      counts,
    });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFeedback(null);
    try {
      const text = await file.text();
      parseJsonContent(text, file.name);
    } catch (err) {
      setParsedFile(null);
      setFeedback({
        type: "error",
        text: err?.message || "Gagal membaca file JSON backup.",
      });
    }
  };

  const handleSelectSavedFile = async (entry) => {
    setFeedback(null);
    try {
      const { data } = await api.post("/backup/read-file", {
        path: entry.path,
      });
      parseJsonContent(data.content, data.filename);
    } catch (err) {
      const serverMsg =
        typeof err?.response?.data === "string"
          ? err.response.data
          : err?.response?.data?.message;
      setFeedback({
        type: "error",
        text: serverMsg || err?.message || "Gagal membaca file dari folder Download.",
      });
    }
  };

  const executeImport = async () => {
    if (!parsedFile) return;
    setFeedback(null);
    setImporting(true);
    try {
      const { data } = await api.post("/backup/import", {
        mode: importMode,
        backup: parsedFile.backup,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["todos"] }),
        queryClient.invalidateQueries({ queryKey: ["schedules"] }),
        queryClient.invalidateQueries({ queryKey: ["finance-accounts"] }),
        queryClient.invalidateQueries({ queryKey: ["finance-transactions"] }),
      ]);

      setFeedback({
        type: "success",
        text: `Import (${data.mode === "replace" ? "Replace" : "Merge"}) berhasil: ${data.tasks} Todo, ${data.schedules} Schedule, ${data.finance_accounts} Akun, ${data.finance_transactions} Transaksi dipulihkan.`,
      });
      setParsedFile(null);
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err?.response?.data?.message ||
          err?.message ||
          "Gagal mengimpor data ke database lokal.",
      });
    } finally {
      setImporting(false);
      setConfirmReplaceOpen(false);
    }
  };

  const triggerImport = () => {
    if (!parsedFile) return;
    if (importMode === "replace") {
      setConfirmReplaceOpen(true);
    } else {
      executeImport();
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Preferensi & Data
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Pengaturan</h1>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex flex-col gap-2 rounded-2xl border px-4 py-3 text-xs ${
            feedback.type === "success"
              ? "border-foreground bg-foreground text-background"
              : "border-destructive bg-destructive/10 text-destructive"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            )}
            <p className="leading-relaxed font-medium">{feedback.text}</p>
          </div>

          {feedback.savedPath && (
            <div className="ml-6 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background/15 px-3 py-2 font-mono text-[11px]">
              <span className="break-all select-all">
                Lokasi: {feedback.savedPath}
              </span>
              <button
                type="button"
                onClick={() => handleCopyPath(feedback.savedPath)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-background/20 px-2 py-1 text-[10px] font-sans font-medium hover:bg-background/30"
              >
                {copiedPath ? (
                  <>
                    <Check className="size-3" />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    Salin Path
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bento Grid Export & Import */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        {/* 0. SINKRONISASI BACKUP VIA LOCAL SHARE */}
        <section className="md:col-span-12 rounded-2xl border border-foreground/20 bg-card p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-foreground text-background">
                <Wifi className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">
                  Kirim Backup via Local Share
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Kirim file backup JSON langsung ke perangkat lain di Wi-Fi
                  yang sama dalam satu klik.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadSharePeers}
              className="h-8 gap-1.5 self-start text-xs sm:self-auto"
            >
              <RefreshCw className="size-3.5" />
              Pindai Perangkat
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            {peers.length === 0 ? (
              <div className="flex-1 rounded-xl border border-dashed border-border px-4 py-3 text-xs text-muted-foreground">
                Belum ada perangkat lain terdeteksi. Pastikan Daily Tracker
                terbuka di perangkat tujuan pada Wi-Fi yang sama.
              </div>
            ) : (
              <div className="flex flex-1 flex-wrap gap-2">
                {peers.map((peer) => {
                  const isSelected = peer.device_id === selectedPeerId;
                  const Icon = peer.os === "android" ? Smartphone : Laptop;
                  return (
                    <button
                      key={peer.device_id}
                      type="button"
                      onClick={() => setSelectedPeerId(peer.device_id)}
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-background hover:bg-muted"
                      }`}
                    >
                      <Icon className="size-3.5" />
                      <span>{peer.device_name}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          isSelected ? "opacity-75" : "text-muted-foreground"
                        }`}
                      >
                        {peer.ip}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <Button
              type="button"
              onClick={handleSendBackupToPeer}
              disabled={!selectedPeer || sendingBackup}
              className="shrink-0 gap-1.5"
            >
              {sendingBackup ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Mengirim...
                </>
              ) : (
                <>
                  <Send className="size-4" />
                  Kirim Backup
                </>
              )}
            </Button>
          </div>
        </section>

        {/* 1. EXPORT DATA */}
        <section className="md:col-span-6 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted">
                  <Download className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold">Export Backup Data</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Simpan seluruh database SQLite ke folder Download
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px] font-mono">
                .JSON
              </Badge>
            </div>

            <div className="mt-4 rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground space-y-1.5">
              <p className="font-medium text-foreground flex items-center gap-1.5">
                <Database className="size-3.5" />
                Cakupan Data Backup:
              </p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Semua daftar tugas & catatan harian (Todo)</li>
                <li>Semua jadwal & agenda kegiatan (Schedule)</li>
                <li>Semua akun bank, e-wallet & tunai (Finance Accounts)</li>
                <li>Semua riwayat pemasukan, pengeluaran & transfer</li>
                <li>Semua daftar file anime & pengelolaannya (Anime Files)</li>
              </ul>
              <p className="pt-1 text-[11px]">
                Target folder:{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
                  /storage/emulated/0/Download/
                </code>{" "}
                (Android) atau{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
                  ~/Downloads/
                </code>{" "}
                (Desktop).
              </p>
            </div>
          </div>

          <div className="mt-5">
            <Button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="w-full gap-2"
            >
              {exporting ? (
                <>
                  <RefreshCw className="size-4 animate-spin" />
                  Menyimpan Backup...
                </>
              ) : (
                <>
                  <Download className="size-4" />
                  Export Data (.json)
                </>
              )}
            </Button>
          </div>
        </section>

        {/* 2. IMPORT DATA */}
        <section className="md:col-span-6 flex flex-col justify-between rounded-2xl border border-border bg-card p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted">
                  <Upload className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold">Import / Restore Data</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Pulihkan data dari file backup JSON sebelumnya
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-[10px]">
                SQLite Sync
              </Badge>
            </div>

            {/* Pilih Mode Import */}
            <div className="mt-4 space-y-2">
              <span className="text-xs font-medium">Mode Pemulihan:</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setImportMode("merge")}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                    importMode === "merge"
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background hover:bg-muted"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Layers className="size-3.5" />
                    Merge (Gabung)
                  </span>
                  <span
                    className={`text-[11px] leading-snug ${
                      importMode === "merge"
                        ? "opacity-80"
                        : "text-muted-foreground"
                    }`}
                  >
                    Tambah & perbarui data tanpa menghapus data lama.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setImportMode("replace")}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                    importMode === "replace"
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background hover:bg-muted"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <RefreshCw className="size-3.5" />
                    Replace (Timpa)
                  </span>
                  <span
                    className={`text-[11px] leading-snug ${
                      importMode === "replace"
                        ? "opacity-80"
                        : "text-muted-foreground"
                    }`}
                  >
                    Hapus seluruh data saat ini lalu ganti isi backup.
                  </span>
                </button>
              </div>
            </div>

            {/* Pilih File Input agar Android File Picker tidak memblokir .json */}
            <div className="mt-4">
              <input
                ref={fileInputRef}
                type="file"
                accept={IS_ANDROID ? "*/*" : ".json,application/json"}
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-between rounded-xl border border-dashed border-border bg-muted/30 px-3.5 py-3 text-left text-xs hover:bg-muted/60"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <FileJson className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium">
                    {parsedFile
                      ? parsedFile.fileName
                      : "Pilih file daily-tracker-backup-*.json"}
                  </span>
                </span>
                <span className="shrink-0 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium">
                  Browse
                </span>
              </button>
            </div>

            {/* Daftar cepat file .json yang ada di folder Download */}
            {savedFiles.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <FolderOpen className="size-3" />
                    File JSON di Folder Download:
                  </span>
                  <button
                    type="button"
                    onClick={refreshSavedFiles}
                    disabled={loadingFiles}
                    className="underline hover:text-foreground"
                  >
                    Refresh
                  </button>
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1 rounded-xl border border-border bg-muted/20 p-1.5">
                  {savedFiles.map((item) => (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => handleSelectSavedFile(item)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                        parsedFile?.fileName === item.filename
                          ? "bg-foreground text-background font-medium"
                          : "hover:bg-muted"
                      }`}
                    >
                      <span className="truncate pr-2 font-mono">
                        {item.filename}
                      </span>
                      <span className="shrink-0 opacity-70">
                        {Math.max(1, Math.round(item.size_bytes / 1024))} KB
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Preview File Backup yang Dipilih */}
            {parsedFile && (
              <div className="mt-3 rounded-xl border border-border bg-muted/40 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Pratinjau Isi Backup</span>
                  <span>
                    {new Date(parsedFile.exportedAt).toLocaleString("id-ID")}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 text-center">
                  <div className="rounded-lg border border-border bg-background py-1.5">
                    <div className="tabular-nums text-sm font-bold">
                      {parsedFile.counts.tasks}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Todo</div>
                  </div>
                  <div className="rounded-lg border border-border bg-background py-1.5">
                    <div className="tabular-nums text-sm font-bold">
                      {parsedFile.counts.schedules}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Schedule
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-background py-1.5">
                    <div className="tabular-nums text-sm font-bold">
                      {parsedFile.counts.finance_accounts}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Akun</div>
                  </div>
                  <div className="rounded-lg border border-border bg-background py-1.5">
                    <div className="tabular-nums text-sm font-bold">
                      {parsedFile.counts.finance_transactions}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Transaksi
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-background py-1.5">
                    <div className="tabular-nums text-sm font-bold">
                      {parsedFile.counts.anime_files}
                    </div>
                    <div className="text-[10px] text-muted-foreground">Anime</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5">
            <Button
              type="button"
              onClick={triggerImport}
              disabled={!parsedFile || importing}
              variant={importMode === "replace" ? "destructive" : "default"}
              className="w-full gap-2"
            >
              {importing ? (
                <>
                  <RefreshCw className="size-4 animate-spin" />
                  Mengimpor Data...
                </>
              ) : (
                <>
                  <Upload className="size-4" />
                  {importMode === "replace"
                    ? "Timpa & Import Backup"
                    : "Gabungkan & Import Backup"}
                </>
              )}
            </Button>
          </div>
        </section>

        {/* 3. INFO LOKAL */}
        <section className="md:col-span-12 flex items-start gap-3 rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-foreground" />
          <p className="leading-relaxed">
            File backup disimpan langsung ke folder Download perangkat dalam format{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
              JSON
            </code>
            . Kamu bisa memindahkan file hasil export antara PC/Linux dan
            Android lalu memilihnya langsung dari daftar atau lewat tombol Browse.
          </p>
        </section>

        {/* 4. CACHE VIDEO ANIME */}
        <VideoCacheCard />

        {/* 4b. DATABASE ANIME */}
        <AnimeDatabaseCard />

        {/* 5. AKUN SOSIAL */}
        <SocialAccountsSection />
      </div>

      {/* Konfirmasi Mode Replace */}
      <AlertDialog
        open={confirmReplaceOpen}
        onOpenChange={setConfirmReplaceOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Timpa Seluruh Data Saat Ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Mode <strong>Replace</strong> akan menghapus semua Todo,
              Schedule, Akun, dan Transaksi yang ada di perangkat ini lalu
              menggantinya dengan isi file{" "}
              <strong>{parsedFile?.fileName}</strong>. Tindakan ini tidak bisa
              dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={importing}>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={executeImport} disabled={importing}>
              {importing ? "Memproses..." : "Ya, Timpa Semua Data"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
