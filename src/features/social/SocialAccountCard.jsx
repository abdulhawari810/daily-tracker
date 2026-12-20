import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Check, ExternalLink, Loader2, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FastInput } from "@/components/ui/fast-input";
import { useToast } from "@/components/ui/toast";
import { profileUrl, saveSocialLink, useSocialLinks } from "./socialLinks";

/** Pratinjau ringkas profil publik GitHub (dari api.github.com). */
export function GithubProfilePreview({ username }) {
  const query = useQuery({
    queryKey: ["github-profile", username],
    queryFn: async () => {
      const res = await fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}`,
      );
      if (!res.ok) {
        throw new Error(
          res.status === 404
            ? "User GitHub tidak ditemukan."
            : `GitHub API error ${res.status}.`,
        );
      }
      return res.json();
    },
    enabled: Boolean(username),
    retry: false,
    staleTime: 5 * 60_000,
  });

  if (!username) return null;

  if (query.isLoading) {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-muted/40 p-3 text-[11px] text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" />
        Mengambil profil GitHub...
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="mt-3 rounded-xl border border-dashed border-border bg-muted/40 p-3 text-[11px] text-muted-foreground">
        {query.error?.message || String(query.error)}
      </div>
    );
  }

  const profile = query.data;
  return (
    <div className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
      {profile.avatar_url ? (
        <img
          src={profile.avatar_url}
          alt=""
          className="size-10 shrink-0 rounded-full border border-border"
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">
          {profile.name || profile.login}
        </p>
        {profile.bio ? (
          <p className="truncate text-[10px] text-muted-foreground">
            {profile.bio}
          </p>
        ) : null}
        <p className="text-[10px] text-muted-foreground">
          {profile.public_repos} repo · {profile.followers} follower
        </p>
      </div>
    </div>
  );
}

/** Kartu kaitkan/lepas akun untuk satu platform (GitHub / Facebook). */
export function SocialAccountCard({ id, label, icon: Icon, note, children }) {
  const links = useSocialLinks();
  const value = links[id] || "";
  const [draft, setDraft] = useState(value);
  const { success, error } = useToast();

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const save = () => {
    saveSocialLink(id, draft);
    success(`${label} ${draft.trim() ? "berhasil dikaitkan" : "dilepas"}.`);
  };

  const open = async () => {
    try {
      await openUrl(profileUrl(id, value));
    } catch {
      error(`Gagal membuka tautan ${label}.`);
    }
  };

  const unlink = () => {
    saveSocialLink(id, "");
    success(`${label} dilepas.`);
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
            <Icon className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold">{label}</h3>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  value
                    ? "border-foreground/30 bg-foreground text-background"
                    : "border-border text-muted-foreground"
                }`}
              >
                {value ? "Terkait" : "Belum terkait"}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {value ? profileUrl(id, value) : "Belum ada akun yang dikaitkan."}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={open}
            disabled={!value}
            className="h-8 gap-1.5 text-xs"
          >
            <ExternalLink className="size-3.5" />
            Buka
          </Button>
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={unlink}
              aria-label={`Lepas kaitan ${label}`}
              className="h-8 px-2 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <FastInput
          placeholder={`Username atau URL ${label}`}
          value={draft}
          onValueChange={setDraft}
          debounceMs={0}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              save();
            }
          }}
          className="h-9 text-xs"
        />
        <Button
          type="button"
          size="sm"
          onClick={save}
          className="h-9 shrink-0 gap-1.5"
        >
          <Check className="size-3.5" />
          Simpan
        </Button>
      </div>

      {note ? (
        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
          {note}
        </p>
      ) : null}

      {children}
    </div>
  );
}
