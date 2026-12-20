import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openPath } from "@tauri-apps/plugin-opener";
import { Link } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  File,
  FileText,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Laptop,
  Loader2,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Upload,
  Wifi,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FastForm, FastField } from "@/components/ui/FastForm";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { formatBytes } from "@/lib/utils";

const HISTORY_STORAGE_KEY = "daily-tracker-local-share-history-v1";
const PEERS_HISTORY_KEY = "daily-tracker-local-share-peers-v1";

function loadSavedHistory() {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(items) {
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(items.slice(0, 100)),
    );
  } catch {
    // ignore storage quota errors
  }
}

function loadPeersHistory() {
  try {
    const raw = window.localStorage.getItem(PEERS_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    // Status online hanya valid untuk sesi berjalan; paksa offline saat load.
    return Array.isArray(parsed)
      ? parsed.map((peer) => ({ ...peer, online: false }))
      : [];
  } catch {
    return [];
  }
}

function savePeersHistory(items) {
  try {
    window.localStorage.setItem(
      PEERS_HISTORY_KEY,
      JSON.stringify(items.slice(0, 50)),
    );
  } catch {
    // ignore storage quota errors
  }
}

function formatLastSeen(ms) {
  if (!ms) return "Belum pernah terhubung";
  const diff = Math.max(0, Date.now() - ms);
  if (diff < 60_000) return "Terakhir terlihat baru saja";
  if (diff < 3_600_000) {
    return `Terakhir terlihat ${Math.floor(diff / 60_000)} menit lalu`;
  }
  if (diff < 86_400_000) {
    return `Terakhir terlihat ${Math.floor(diff / 3_600_000)} jam lalu`;
  }
  return `Terakhir terlihat ${new Date(ms).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
}

function OsIcon({ os, className = "size-5" }) {
  if (os === "android") return <Smartphone className={className} />;
  return <Laptop className={className} />;
}

export default function LocalSharePage() {
  const toast = useToast();
  const [selfInfo, setSelfInfo] = useState(null);
  const [peers, setPeers] = useState([]);
  const [knownPeers, setKnownPeers] = useState(() => loadPeersHistory());
  const [selectedPeerId, setSelectedPeerId] = useState("");

  // Riwayat terpadu: { id, direction: "received" | "sent", kind, sender_name, target_name, text, file_name, file_path, file_size, created_at }
  const [history, setHistory] = useState(() => loadSavedHistory());
  const [historyFilter, setHistoryFilter] = useState("all");
  const [isDragging, setIsDragging] = useState(false);

  // Preview file sebelum kirim (mendukung single & multi send)
  const [pendingFiles, setPendingFiles] = useState([]);
  const pendingFilesRef = useRef([]);
  pendingFilesRef.current = pendingFiles;

  // Progress & status
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [sendingText, setSendingText] = useState(false);
  const [sendingFile, setSendingFile] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [manualFilePath, setManualFilePath] = useState("");
  const [clearHistoryOpen, setClearHistoryOpen] = useState(false);

  const fileInputRef = useRef(null);

  const loadInitial = async () => {
    try {
      const [info, peerList, itemList] = await Promise.all([
        invoke("get_share_info"),
        invoke("get_discovered_peers"),
        invoke("get_received_items"),
      ]);
      setSelfInfo(info);
      setPeers(peerList);
      setHistory((prev) => {
        const sentOnly = prev.filter((i) => i.direction === "sent");
        const receivedItems = (itemList || []).map((i) => ({
          ...i,
          direction: "received",
        }));
        return [...receivedItems, ...sentOnly]
          .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
          .slice(0, 100);
      });
      if (peerList.length > 0 && !selectedPeerId) {
        const firstOnline = peerList.find((p) => p.online) || peerList[0];
        setSelectedPeerId(firstOnline.device_id);
      }
    } catch (err) {
      setErrorMsg(
        typeof err === "string"
          ? err
          : "Local Share berjalan penuh saat aplikasi dibuka di Tauri (Desktop / Android).",
      );
    }
  };

  useEffect(() => {
    loadInitial();

    let unlistenPeers;
    let unlistenItem;

    const setupListeners = async () => {
      try {
        unlistenPeers = await listen("local-share://peers-updated", (event) => {
          const next = Array.isArray(event.payload) ? event.payload : [];
          setPeers(next);
        });
        unlistenItem = await listen("local-share://item-received", (event) => {
          if (event.payload) {
            setHistory((prev) =>
              [{ ...event.payload, direction: "received" }, ...prev].slice(
                0,
                100,
              ),
            );
          }
        });
      } catch {
        // Running outside Tauri webview
      }
    };

    setupListeners();

    return () => {
      unlistenPeers?.();
      unlistenItem?.();
    };
  }, []);

  useEffect(() => {
    if (!Array.isArray(peers) || peers.length === 0) return;
    setKnownPeers((prev) => {
      const map = new Map(prev.map((p) => [p.device_id, p]));
      for (const peer of peers) {
        const old = map.get(peer.device_id) || {};
        map.set(peer.device_id, {
          ...old,
          ...peer,
          last_seen_ms: peer.online
            ? Date.now()
            : (peer.last_seen_ms ?? old.last_seen_ms),
        });
      }
      const next = [...map.values()]
        .sort(
          (a, b) =>
            Number(b.online) - Number(a.online) ||
            (b.last_seen_ms || 0) - (a.last_seen_ms || 0),
        )
        .slice(0, 50);
      savePeersHistory(next);
      return next;
    });
  }, [peers]);

  useEffect(() => {
    const onlinePeers = knownPeers.filter((p) => p.online);
    if (
      onlinePeers.length > 0 &&
      !onlinePeers.some((p) => p.device_id === selectedPeerId)
    ) {
      setSelectedPeerId(onlinePeers[0].device_id);
    }
  }, [knownPeers, selectedPeerId]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    return () => {
      pendingFilesRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  const selectedPeer =
    knownPeers.find((p) => p.device_id === selectedPeerId && p.online) || null;
  const onlinePeerCount = knownPeers.filter((p) => p.online).length;

  const filteredHistory = useMemo(() => {
    if (historyFilter === "all") return history;
    return history.filter((item) => item.direction === historyFilter);
  }, [history, historyFilter]);

  const totalPendingBytes = useMemo(
    () => pendingFiles.reduce((sum, item) => sum + (item.file?.size || 0), 0),
    [pendingFiles],
  );

  const buildPendingItems = (fileList) =>
    Array.from(fileList || []).map((file, idx) => {
      const isImage = file.type.startsWith("image/");
      const isVideo = file.type.startsWith("video/");
      return {
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        kind: isImage ? "image" : isVideo ? "video" : "file",
        previewUrl: isImage || isVideo ? URL.createObjectURL(file) : "",
      };
    });

  const clearPendingFiles = () => {
    pendingFiles.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setPendingFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removePendingFile = (id) => {
    setPendingFiles((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
  };

  const addFilesToPending = (fileList) => {
    const newItems = buildPendingItems(fileList);
    if (newItems.length === 0) return;
    setPendingFiles((prev) => [...prev, ...newItems]);
    setErrorMsg("");
    setStatusMsg("");
  };

  const handleSelectFile = (e) => {
    addFilesToPending(e.target.files);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSendText = async (values, { form }) => {
    const text = (values.text || "").trim();
    if (!text || !selectedPeer) return;

    setSendingText(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await invoke("send_text_to_peer", {
        ip: selectedPeer.ip,
        port: selectedPeer.http_port,
        text,
      });
      setHistory((prev) =>
        [
          {
            id: `sent-${Date.now()}`,
            direction: "sent",
            kind: "text",
            sender_name: selfInfo?.device_name || "Perangkat Ini",
            target_name: selectedPeer.device_name,
            text,
            created_at: new Date().toISOString(),
          },
          ...prev,
        ].slice(0, 100),
      );
      setStatusMsg(`Teks terkirim ke ${selectedPeer.device_name}.`);
      toast.success(`Teks terkirim ke ${selectedPeer.device_name}`);
      form.reset();
    } catch (err) {
      toast.error("Gagal mengirim teks");
      setErrorMsg(
        typeof err === "string"
          ? err
          : "Gagal mengirim teks. Pastikan firewall di PC mengizinkan port TCP 45679.",
      );
    } finally {
      setSendingText(false);
    }
  };

  const reportProgress = (payload) => {
    window.dispatchEvent(
      new CustomEvent("daily-tracker:progress", { detail: payload }),
    );
  };

  const uploadSingleFile = (file, peer, index, totalCount) =>
    new Promise((resolve, reject) => {
      const url = `http://${peer.ip}:${peer.http_port}/upload`;

      reportProgress({
        id: `up-${Date.now()}-${index}`,
        direction: "send",
        file_name: file.name,
        transferred: 0,
        total: file.size,
        percent: 0,
        done: false,
        currentIndex: index + 1,
        totalCount,
      });

      const xhr = new XMLHttpRequest();
      xhr.open("POST", url, true);
      xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
      xhr.setRequestHeader("x-file-size", String(file.size));
      xhr.setRequestHeader(
        "x-sender-name",
        selfInfo?.device_name || "Daily Tracker",
      );

      xhr.upload.onprogress = (ev) => {
        if (!ev.lengthComputable) return;
        const percent = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
        reportProgress({
          id: "upload",
          direction: "send",
          file_name: file.name,
          transferred: ev.loaded,
          total: ev.total,
          percent,
          done: percent >= 100 && index + 1 >= totalCount,
          currentIndex: index + 1,
          totalCount,
        });
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(new Error(`"${file.name}": Upload gagal (HTTP ${xhr.status}).`));
        }
      };

      xhr.onerror = () => {
        const hint =
          peer.os === "linux"
            ? `Di Linux, pastikan port diizinkan (sudo ufw allow ${peer.http_port}/tcp).`
            : "Pastikan aplikasi Daily Tracker sedang terbuka di layar perangkat tujuan dan terhubung di Wi-Fi yang sama.";
        reject(
          new Error(
            `Gagal terhubung ke ${peer.device_name} (${peer.ip}:${peer.http_port}) saat mengirim "${file.name}". ${hint}`,
          ),
        );
      };

      xhr.send(file);
    });

  const handleConfirmSendFiles = async () => {
    if (pendingFiles.length === 0 || !selectedPeer) return;

    const queue = [...pendingFiles];
    const totalCount = queue.length;
    const targetPeer = selectedPeer;

    setSendingFile(true);
    setErrorMsg("");
    setStatusMsg("");

    let successCount = 0;
    const failedMessages = [];
    const sentHistoryEntries = [];

    for (let i = 0; i < queue.length; i += 1) {
      const { file } = queue[i];
      try {
        await uploadSingleFile(file, targetPeer, i, totalCount);
        successCount += 1;
        sentHistoryEntries.push({
          id: `sent-file-${Date.now()}-${i}`,
          direction: "sent",
          kind: "file",
          sender_name: selfInfo?.device_name || "Perangkat Ini",
          target_name: targetPeer.device_name,
          file_name: file.name,
          file_size: file.size,
          created_at: new Date().toISOString(),
        });
      } catch (err) {
        failedMessages.push(err?.message || `Gagal mengirim "${file.name}".`);
      }
    }

    setSendingFile(false);

    if (sentHistoryEntries.length > 0) {
      setHistory((prev) => [...sentHistoryEntries.reverse(), ...prev].slice(0, 100));
    }

    if (failedMessages.length === 0) {
      setStatusMsg(
        totalCount === 1
          ? `File "${queue[0].file.name}" berhasil dikirim ke ${targetPeer.device_name}.`
          : `${successCount} file berhasil dikirim ke ${targetPeer.device_name}.`,
      );
      toast.success(
        totalCount === 1
          ? `File terkirim ke ${targetPeer.device_name}`
          : `${successCount} file terkirim ke ${targetPeer.device_name}`,
      );
      clearPendingFiles();
      window.setTimeout(() => reportProgress(null), 1200);
    } else {
      reportProgress(null);
      toast.error(`${failedMessages.length} file gagal dikirim`);
      if (successCount > 0) {
        setStatusMsg(
          `${successCount} dari ${totalCount} file berhasil dikirim ke ${targetPeer.device_name}.`,
        );
      }
      setErrorMsg(failedMessages.join("\n"));
    }
  };

  const handleSendFileByPath = async (e) => {
    e.preventDefault();
    const cleanPath = manualFilePath.trim();
    if (!cleanPath || !selectedPeer) return;

    setSendingFile(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      await invoke("send_file_to_peer", {
        ip: selectedPeer.ip,
        port: selectedPeer.http_port,
        filePath: cleanPath,
      });
      const fileName = cleanPath.split(/[/\\]/).pop() || cleanPath;
      setHistory((prev) =>
        [
          {
            id: `sent-path-${Date.now()}`,
            direction: "sent",
            kind: "file",
            sender_name: selfInfo?.device_name || "Perangkat Ini",
            target_name: selectedPeer.device_name,
            file_name: fileName,
            created_at: new Date().toISOString(),
          },
          ...prev,
        ].slice(0, 100),
      );
      setStatusMsg(`File "${fileName}" terkirim ke ${selectedPeer.device_name}.`);
      setManualFilePath("");
    } catch (err) {
      setErrorMsg(typeof err === "string" ? err : "Gagal mengirim file.");
    } finally {
      setSendingFile(false);
    }
  };

  const handleCopyText = async (item) => {
    if (!item.text) return;
    try {
      await navigator.clipboard.writeText(item.text);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpenPath = async (targetPath, openParent = false) => {
    if (!targetPath) return;
    try {
      let finalPath = targetPath;
      if (openParent) {
        const lastSlash = Math.max(
          targetPath.lastIndexOf("/"),
          targetPath.lastIndexOf("\\"),
        );
        if (lastSlash > 0) {
          finalPath = targetPath.slice(0, lastSlash);
        }
      }
      await openPath(finalPath);
    } catch (err) {
      setErrorMsg(
        typeof err === "string"
          ? err
          : "Tidak dapat membuka path ini secara langsung di perangkat Anda.",
      );
    }
  };

  const handleDropFile = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    addFilesToPending(e.dataTransfer?.files);
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-16 lg:pb-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <Link
            to="/tools"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            Kembali ke Tools
          </Link>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">Local Share</h1>
            <Badge variant="outline" className="text-[11px]">
              Wi-Fi LAN
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {selfInfo
              ? `Perangkat ini: ${selfInfo.device_name} (${selfInfo.os.toUpperCase()}) · Port ${selfInfo.http_port}`
              : "Kirim gambar, video, dokumen & teks antar perangkat dalam satu jaringan Wi-Fi."}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={loadInitial}
          className="h-8 gap-1.5 self-start text-xs sm:self-auto"
        >
          <RefreshCw className="size-3.5" />
          Pindai Ulang
        </Button>
      </header>

      {statusMsg && (
        <div className="rounded-xl border border-foreground/20 bg-card px-4 py-3 text-xs font-medium">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left: Daftar Perangkat & Form Kirim */}
        <div className="lg:col-span-6 space-y-4">
          {/* Discovered Peers */}
          <Card className="rounded-2xl border-border bg-card gap-0 py-0">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Wifi className="size-4" />
                  <span>Perangkat di Wi-Fi yang Sama</span>
                </div>
                <Badge variant="outline" className="text-[11px]">
                  {onlinePeerCount} online · {knownPeers.length} dikenal
                </Badge>
              </div>

              {knownPeers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground">
                    Belum ada perangkat lain terdeteksi
                  </p>
                  <p>
                    Pastikan aplikasi Daily Tracker terbuka di perangkat lain
                    pada jaringan Wi-Fi yang sama.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {knownPeers.map((peer) => {
                    const isOnline = Boolean(peer.online);
                    const isSelected =
                      isOnline && peer.device_id === selectedPeerId;
                    return (
                      <li key={peer.device_id}>
                        <button
                          type="button"
                          onClick={() =>
                            isOnline && setSelectedPeerId(peer.device_id)
                          }
                          disabled={!isOnline}
                          className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                            isSelected
                              ? "border-foreground bg-foreground text-background"
                              : isOnline
                                ? "border-border bg-background hover:bg-muted"
                                : "border-border bg-muted/30 opacity-60"
                          } ${isOnline ? "" : "cursor-not-allowed"}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <OsIcon os={peer.os} className="size-5 shrink-0" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">
                                {peer.device_name}
                              </p>
                              <p
                                className={`truncate text-[11px] font-mono ${
                                  isSelected
                                    ? "opacity-80"
                                    : "text-muted-foreground"
                                }`}
                              >
                                {(peer.os || "unknown").toUpperCase()} ·{" "}
                                {peer.ip}:{peer.http_port}
                              </p>
                              {!isOnline && (
                                <p className="truncate text-[10px] text-muted-foreground">
                                  {formatLastSeen(peer.last_seen_ms)}
                                </p>
                              )}
                            </div>
                          </div>
                          {isSelected ? (
                            <Badge
                              variant="outline"
                              className="border-background/40 text-background text-[10px]"
                            >
                              Dipilih
                            </Badge>
                          ) : (
                            <Badge
                              variant={isOnline ? "default" : "outline"}
                              className="text-[10px]"
                            >
                              {isOnline ? "Online" : "Offline"}
                            </Badge>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Kirim Teks / Link */}
          <Card className="rounded-2xl border-border bg-card gap-0 py-0">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-border pb-3 text-sm font-semibold">
                <FileText className="size-4" />
                <span>Kirim Teks / Clipboard</span>
              </div>

              <FastForm onSubmitValues={handleSendText} className="space-y-3">
                <FastField name="share-text" label="Pesan atau Link">
                  <Textarea
                    id="share-text"
                    name="text"
                    rows={3}
                    placeholder="Tempel teks atau link yang ingin disalin di perangkat tujuan..."
                    required
                  />
                </FastField>
                <Button
                  type="submit"
                  className="w-full gap-1.5"
                  disabled={!selectedPeer || sendingText}
                >
                  {sendingText ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                  {selectedPeer
                    ? `Kirim Teks ke ${selectedPeer.device_name}`
                    : "Pilih Perangkat Tujuan"}
                </Button>
              </FastForm>
            </CardContent>
          </Card>

          {/* Kirim Gambar / Video / Dokumen dengan Preview */}
          <Card className="rounded-2xl border-border bg-card gap-0 py-0">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-border pb-3 text-sm font-semibold">
                <Upload className="size-4" />
                <span>Kirim Gambar, Video, atau File</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleSelectFile}
                className="sr-only"
                id="local-share-file-input"
              />

              {pendingFiles.length === 0 ? (
                <button
                  type="button"
                  disabled={sendingFile}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDropFile}
                  className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-5 text-xs font-medium transition-colors ${
                    isDragging
                      ? "border-foreground bg-muted text-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  }`}
                >
                  <Upload className="size-4" />
                  <span>
                    {isDragging
                      ? "Lepaskan file di sini..."
                      : "Pilih atau seret 1 / banyak gambar, video, atau file..."}
                  </span>
                </button>
              ) : (
                <div
                  className="rounded-xl border border-border bg-muted/40 p-3 space-y-3"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDropFile}
                >
                  {/* Header daftar file terpilih */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold">
                      {pendingFiles.length} file dipilih ·{" "}
                      <span className="tabular-nums text-muted-foreground font-normal">
                        {formatBytes(totalPendingBytes)}
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={sendingFile}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 gap-1 px-2 text-[11px]"
                    >
                      <Upload className="size-3" />
                      Tambah
                    </Button>
                  </div>

                  {/* Single File Preview */}
                  {pendingFiles.length === 1 ? (
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card">
                            {pendingFiles[0].kind === "image" ? (
                              <ImageIcon className="size-4" />
                            ) : pendingFiles[0].kind === "video" ? (
                              <Film className="size-4" />
                            ) : (
                              <File className="size-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">
                              {pendingFiles[0].file.name}
                            </p>
                            <p className="tabular-nums text-[11px] text-muted-foreground">
                              {formatBytes(pendingFiles[0].file.size)}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removePendingFile(pendingFiles[0].id)}
                          disabled={sendingFile}
                          aria-label="Hapus file"
                          className="size-7 shrink-0"
                        >
                          <X className="size-4" />
                        </Button>
                      </div>

                      {pendingFiles[0].previewUrl &&
                        pendingFiles[0].kind === "image" && (
                          <img
                            src={pendingFiles[0].previewUrl}
                            alt={pendingFiles[0].file.name}
                            className="max-h-48 w-full rounded-lg border border-border object-contain bg-background"
                          />
                        )}

                      {pendingFiles[0].previewUrl &&
                        pendingFiles[0].kind === "video" && (
                          <video
                            src={pendingFiles[0].previewUrl}
                            controls
                            className="max-h-48 w-full rounded-lg border border-border bg-background"
                          />
                        )}
                    </div>
                  ) : (
                    /* Multi File Preview List */
                    <ul className="max-h-60 space-y-2 overflow-y-auto pr-0.5">
                      {pendingFiles.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {item.kind === "image" && item.previewUrl ? (
                              <img
                                src={item.previewUrl}
                                alt={item.file.name}
                                className="size-9 shrink-0 rounded-md border border-border object-cover"
                              />
                            ) : (
                              <div className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50">
                                {item.kind === "video" ? (
                                  <Film className="size-4" />
                                ) : (
                                  <File className="size-4" />
                                )}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium">
                                {item.file.name}
                              </p>
                              <p className="tabular-nums text-[11px] text-muted-foreground">
                                {formatBytes(item.file.size)}
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removePendingFile(item.id)}
                            disabled={sendingFile}
                            aria-label={`Hapus ${item.file.name}`}
                            className="size-7 shrink-0"
                          >
                            <X className="size-3.5" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={clearPendingFiles}
                      disabled={sendingFile}
                      className="flex-1"
                    >
                      Batal
                    </Button>
                    <Button
                      type="button"
                      onClick={handleConfirmSendFiles}
                      disabled={!selectedPeer || sendingFile}
                      className="flex-1 gap-1.5"
                    >
                      {sendingFile ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Send className="size-4" />
                      )}
                      {pendingFiles.length > 1
                        ? `Kirim (${pendingFiles.length})`
                        : "Kirim"}
                    </Button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSendFileByPath} className="flex gap-2 pt-1">
                <Input
                  value={manualFilePath}
                  onChange={(e) => setManualFilePath(e.target.value)}
                  placeholder="Atau path file absolut (khusus desktop)..."
                  className="h-9 text-xs"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={
                    !selectedPeer || sendingFile || !manualFilePath.trim()
                  }
                  className="h-9 shrink-0 text-xs"
                >
                  Kirim
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Right: Riwayat Kirim & Terima */}
        <div className="lg:col-span-6">
          <Card className="rounded-2xl border-border bg-card gap-0 py-0">
            <CardContent className="p-5 space-y-3">
              <div className="flex flex-col gap-2.5 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <File className="size-4" />
                    <span>Riwayat Kirim & Terima</span>
                  </div>
                  {history.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setClearHistoryOpen(true)}
                      className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      <Trash2 className="size-3.5" />
                      Hapus
                    </Button>
                  )}
                </div>
                <Tabs value={historyFilter} onValueChange={setHistoryFilter}>
                  <TabsList className="h-8">
                    <TabsTrigger value="all" className="text-[11px] px-2.5">
                      Semua
                    </TabsTrigger>
                    <TabsTrigger value="sent" className="text-[11px] px-2.5">
                      Terkirim
                    </TabsTrigger>
                    <TabsTrigger value="received" className="text-[11px] px-2.5">
                      Diterima
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              {filteredHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-12 text-center text-xs text-muted-foreground">
                  Belum ada riwayat transfer pada filter ini. File yang masuk
                  tersimpan otomatis di folder{" "}
                  <span className="font-mono">Downloads/DailyTracker</span>.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {filteredHistory.map((item) => {
                    const isSent = item.direction === "sent";
                    return (
                      <li
                        key={item.id}
                        className="rounded-xl border border-border bg-background p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isSent ? (
                              <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
                            ) : (
                              <ArrowDownLeft className="size-3.5 shrink-0 text-muted-foreground" />
                            )}
                            <span className="font-semibold truncate">
                              {isSent
                                ? `Ke: ${item.target_name || "Perangkat"}`
                                : `Dari: ${item.sender_name || "Perangkat"}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Badge variant="outline" className="text-[10px]">
                              {isSent ? "Terkirim" : "Diterima"}
                            </Badge>
                            <Badge
                              variant="outline"
                              className="text-[10px] uppercase"
                            >
                              {item.kind}
                            </Badge>
                          </div>
                        </div>

                        {item.kind === "text" ? (
                          <div className="space-y-2">
                            <p className="rounded-lg border border-border bg-muted/40 p-2.5 text-xs whitespace-pre-wrap break-words">
                              {item.text}
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleCopyText(item)}
                              className="h-7 gap-1.5 px-2.5 text-xs"
                            >
                              {copiedId === item.id ? (
                                <>
                                  <Check className="size-3.5" />
                                  Tersalin
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3.5" />
                                  Salin Teks
                                </>
                              )}
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-1 text-xs">
                            <p className="font-medium break-all">
                              {item.file_name}
                            </p>
                            {item.file_size ? (
                              <p className="text-[11px] text-muted-foreground tabular-nums">
                                {formatBytes(item.file_size)}
                              </p>
                            ) : null}
                            {item.file_path && (
                              <div className="space-y-2">
                                <p className="font-mono text-[11px] text-muted-foreground break-all">
                                  {item.file_path}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      handleOpenPath(item.file_path, false)
                                    }
                                    className="h-7 gap-1.5 px-2.5 text-xs"
                                  >
                                    <File className="size-3.5" />
                                    Buka File
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      handleOpenPath(item.file_path, true)
                                    }
                                    className="h-7 gap-1.5 px-2.5 text-xs"
                                  >
                                    <FolderOpen className="size-3.5" />
                                    Buka Folder
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Overlay Pesan Error (tanpa Radix AlertDialog agar aman di Android WebView) */}
      {errorMsg && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          onClick={() => setErrorMsg("")}
        >
          <div
            className="max-h-[calc(100vh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-5 shadow-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold">Terjadi Kesalahan</h3>
              <p className="text-xs text-muted-foreground whitespace-pre-wrap break-words">
                {errorMsg}
              </p>
            </div>
            <div className="flex justify-end">
              <Button type="button" size="sm" onClick={() => setErrorMsg("")}>
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Overlay Konfirmasi Hapus Riwayat (tanpa Radix AlertDialog agar aman di Android WebView) */}
      {clearHistoryOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
          onClick={() => setClearHistoryOpen(false)}
        >
          <div
            className="max-h-[calc(100vh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-5 shadow-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold">Hapus semua riwayat?</h3>
              <p className="text-xs text-muted-foreground">
                Daftar riwayat kirim dan terima di halaman ini akan dikosongkan.
                File yang sudah tersimpan di folder Downloads tidak akan ikut
                terhapus.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setClearHistoryOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setHistory([]);
                  saveHistory([]);
                  setClearHistoryOpen(false);
                  toast.success("Riwayat Local Share dihapus");
                }}
              >
                Hapus
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
