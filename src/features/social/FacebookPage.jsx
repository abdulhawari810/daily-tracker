import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { RiFacebookFill } from "@remixicon/react";
import {
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Settings as SettingsIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { FastInput } from "@/components/ui/fast-input";
import { useToast } from "@/components/ui/toast";
import { fetchFacebookVideoLinks } from "./fbDownloader";
import { profileUrl, useSocialLinks } from "./socialLinks";
import { useSocialSettings } from "./socialSettings";

export default function FacebookPage() {
  const links = useSocialLinks();
  const settings = useSocialSettings();
  const [videoUrl, setVideoUrl] = useState("");
  const [resolved, setResolved] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { success, error: errorToast } = useToast();

  const apiUrl = settings["fb-api-url"] || "";
  const apiKey = settings["fb-api-key"] || "";
  const apiKeyHeader = settings["fb-api-key-header"] || "";

  const resolve = async () => {
    if (!videoUrl.trim()) return;
    setBusy(true);
    setError("");
    setResolved([]);
    try {
      const result = await fetchFacebookVideoLinks({
        apiUrl,
        apiKey,
        apiKeyHeader,
        videoUrl: videoUrl.trim(),
      });
      setResolved(result);
      success(`${result.length} link video ditemukan.`);
    } catch (err) {
      setError(String(err?.message || err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      success("Link disalin.");
    } catch {
      errorToast("Gagal menyalin link.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Akun Sosial
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Facebook</h1>
        <p className="text-xs text-muted-foreground">
          {links.facebook
            ? profileUrl("facebook", links.facebook)
            : "Akun Facebook belum dikaitkan (atur di Settings)."}
        </p>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted">
            <RiFacebookFill className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Video Downloader</h2>
            <p className="text-[11px] text-muted-foreground">
              Tempel URL video Facebook, link MP4 diambil lewat API eksternal.
            </p>
          </div>
        </div>

        {!apiUrl && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-3.5 py-3 text-xs text-muted-foreground">
            <span>API URL belum diatur.</span>
            <Button asChild variant="outline" size="sm" className="h-7 gap-1.5 text-[11px]">
              <Link to="/settings">
                <SettingsIcon className="size-3.5" />
                Atur di Settings
              </Link>
            </Button>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <FastInput
            placeholder="https://www.facebook.com/watch?v=... atau /reel/..."
            value={videoUrl}
            onValueChange={setVideoUrl}
            debounceMs={0}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                resolve();
              }
            }}
            className="h-9 text-xs"
          />
          <Button
            type="button"
            onClick={resolve}
            disabled={busy || !videoUrl.trim()}
            className="h-9 shrink-0 gap-1.5"
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            Ambil Link
          </Button>
        </div>

        {error && (
          <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
            {error}
          </p>
        )}

        {resolved.length > 0 && (
          <div className="mt-3 space-y-2">
            {resolved.map((url, index) => (
              <div
                key={url}
                className="flex items-center gap-2 rounded-xl border border-border bg-background px-2.5 py-2"
              >
                <span className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[9px] font-bold">
                  MP4 {index + 1}
                </span>
                <p className="min-w-0 flex-1 truncate font-mono text-[10px] text-muted-foreground">
                  {url}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => copy(url)}
                  aria-label="Salin link"
                  className="h-7 shrink-0 px-2"
                >
                  <Copy className="size-3" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openUrl(url).catch(() => {})}
                  aria-label="Buka link video"
                  className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                >
                  <ExternalLink className="size-3" />
                  Buka
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
