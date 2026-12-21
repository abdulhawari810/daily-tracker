import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { RiGithubFill } from "@remixicon/react";
import {
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Settings as SettingsIcon,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { FastInput } from "@/components/ui/fast-input";
import { useToast } from "@/components/ui/toast";
import { githubUsername, useSocialLinks } from "./socialLinks";
import { saveSocialSetting, useSocialSettings } from "./socialSettings";

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** i;
  return `${value >= 100 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function assetExt(name) {
  const index = name.lastIndexOf(".");
  if (index <= 0 || index === name.length - 1) return "FILE";
  return name.slice(index + 1).toUpperCase();
}

async function githubFetch(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? "Tidak ditemukan di GitHub."
        : res.status === 403
          ? "Batas API GitHub tercapai (60 request/jam). Coba lagi nanti."
          : `GitHub API error ${res.status}.`,
    );
  }
  return res.json();
}

function NotLinked() {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-14 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-2xl border border-border bg-muted">
        <RiGithubFill className="size-6" />
      </div>
      <h2 className="mt-4 text-sm font-semibold">Akun GitHub belum dikaitkan</h2>
      <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
        Kaitkan akun GitHub-mu di halaman Settings untuk melihat repo dan
        rilisnya di sini.
      </p>
      <Button asChild size="sm" className="mt-4 gap-1.5">
        <Link to="/settings">
          <SettingsIcon className="size-3.5" />
          Buka Settings
        </Link>
      </Button>
    </div>
  );
}

export default function GithubPage() {
  const links = useSocialLinks();
  const settings = useSocialSettings();
  const username = githubUsername(links.github);
  const [repoDraft, setRepoDraft] = useState("");
  const [downloadingId, setDownloadingId] = useState(null);
  const { success, error: errorToast } = useToast();

  const downloadAsset = async (asset) => {
    setDownloadingId(asset.id);
    try {
      const path = await invoke("download_url", {
        url: asset.browser_download_url,
        filename: asset.name,
      });
      success(`${asset.name} tersimpan ke folder Download.`, {
        description: path,
      });
    } catch (err) {
      errorToast(String(err));
    } finally {
      setDownloadingId(null);
    }
  };

  const reposQuery = useQuery({
    queryKey: ["github-repo-list", username],
    queryFn: () =>
      githubFetch(
        `/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=100`,
      ),
    enabled: Boolean(username),
    retry: false,
    staleTime: 5 * 60_000,
  });

  // Repo terpilih: dari pengaturan, atau repo terbaru milik user.
  const selectedRepo =
    settings["github-repo"] || reposQuery.data?.[0]?.full_name || "";

  const releasesQuery = useQuery({
    queryKey: ["github-releases", selectedRepo],
    queryFn: () => githubFetch(`/repos/${selectedRepo}/releases?per_page=20`),
    enabled: Boolean(selectedRepo),
    retry: false,
    staleTime: 5 * 60_000,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Akun Sosial
          </p>
          <h1 className="text-2xl font-bold tracking-tight">GitHub</h1>
          <p className="text-xs text-muted-foreground">
            Repo dan rilis GitHub dengan tombol unduh file (APK, .deb, .exe, dll).
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
          <Link to="/settings">
            <SettingsIcon className="size-3.5" />
            Atur Akun
          </Link>
        </Button>
      </div>

      {!username ? (
        <NotLinked />
      ) : (
        <>
          {/* Pilih repo */}
          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Repository</h2>
              {reposQuery.isFetching ? (
                <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
              ) : null}
            </div>

            {reposQuery.isError ? (
              <p className="mt-2 text-[11px] text-muted-foreground">
                {reposQuery.error?.message || String(reposQuery.error)}
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(reposQuery.data || []).slice(0, 24).map((repo) => {
                  const isSelected = repo.full_name === selectedRepo;
                  return (
                    <button
                      key={repo.id}
                      type="button"
                      onClick={() =>
                        saveSocialSetting("github-repo", repo.full_name)
                      }
                      className={`max-w-full truncate rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        isSelected
                          ? "border-foreground bg-foreground text-background"
                          : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {repo.name}
                    </button>
                  );
                })}
                {!reposQuery.isLoading && (reposQuery.data || []).length === 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    Tidak ada repo publik.
                  </p>
                )}
              </div>
            )}

            <div className="mt-3 flex gap-2">
              <FastInput
                placeholder="Atau ketik owner/nama-repo..."
                value={repoDraft}
                onValueChange={setRepoDraft}
                debounceMs={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && repoDraft.trim()) {
                    event.preventDefault();
                    saveSocialSetting("github-repo", repoDraft);
                  }
                }}
                className="h-8 text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!repoDraft.trim()}
                onClick={() => saveSocialSetting("github-repo", repoDraft)}
                className="h-8 shrink-0 text-xs"
              >
                Pilih
              </Button>
            </div>

            {selectedRepo ? (
              <p className="mt-2 truncate text-[10px] text-muted-foreground">
                Repo aktif: <span className="font-mono">{selectedRepo}</span>
              </p>
            ) : null}
          </section>

          {/* Daftar rilis */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Rilis Terbaru</h2>
              <button
                type="button"
                onClick={() => releasesQuery.refetch()}
                aria-label="Muat ulang rilis"
                className="flex size-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <RefreshCw
                  className={`size-3 ${releasesQuery.isFetching ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            {!selectedRepo ? (
              <p className="rounded-2xl border border-dashed border-border bg-card px-4 py-6 text-center text-xs text-muted-foreground">
                Pilih repository dulu.
              </p>
            ) : releasesQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-10 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Mengambil rilis...
              </div>
            ) : releasesQuery.isError ? (
              <p className="rounded-2xl border border-dashed border-border bg-card px-4 py-6 text-center text-xs text-muted-foreground">
                {releasesQuery.error?.message || String(releasesQuery.error)}
              </p>
            ) : (releasesQuery.data || []).length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border bg-card px-4 py-6 text-center text-xs text-muted-foreground">
                Repo ini belum punya rilis.
              </p>
            ) : (
              releasesQuery.data.map((release) => (
                <article
                  key={release.id}
                  className="rounded-2xl border border-border bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-bold">
                          {release.name || release.tag_name}
                        </h3>
                        {release.prerelease ? (
                          <span className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[9px] font-bold uppercase text-muted-foreground">
                            Pre
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        {release.tag_name} · {formatDate(release.published_at)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openUrl(release.html_url).catch(() => {})}
                      className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                    >
                      <ExternalLink className="size-3" />
                      Rilis
                    </Button>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    {(release.assets || []).map((asset) => (
                      <div
                        key={asset.id}
                        className="flex items-center gap-2 rounded-xl border border-border bg-background px-2.5 py-1.5"
                      >
                        <span className="w-12 shrink-0 truncate rounded border border-border px-1 py-0.5 text-center text-[9px] font-bold">
                          {assetExt(asset.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-medium">
                            {asset.name}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {formatBytes(asset.size)} · {asset.download_count}{" "}
                            unduhan
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => downloadAsset(asset)}
                          disabled={downloadingId === asset.id}
                          className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                        >
                          {downloadingId === asset.id ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <Download className="size-3" />
                          )}
                          {downloadingId === asset.id ? "..." : "Unduh"}
                        </Button>
                      </div>
                    ))}
                    {(release.assets || []).length === 0 ? (
                      <p className="text-[10px] text-muted-foreground">
                        Tidak ada file di rilis ini.
                      </p>
                    ) : null}
                  </div>
                </article>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
