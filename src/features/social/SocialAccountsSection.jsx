import { useState } from "react";
import { RiFacebookFill, RiGithubFill } from "@remixicon/react";
import { Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FastInput } from "@/components/ui/fast-input";
import { useToast } from "@/components/ui/toast";
import { githubUsername, useSocialLinks } from "./socialLinks";
import {
  saveSocialSetting,
  useSocialSettings,
} from "./socialSettings";
import { GithubProfilePreview, SocialAccountCard } from "./SocialAccountCard";

function FacebookDownloaderSettings() {
  const settings = useSocialSettings();
  const [apiUrl, setApiUrl] = useState(settings["fb-api-url"] || "");
  const [apiKey, setApiKey] = useState(settings["fb-api-key"] || "");
  const [apiKeyHeader, setApiKeyHeader] = useState(
    settings["fb-api-key-header"] || "",
  );
  const { success } = useToast();

  const save = () => {
    saveSocialSetting("fb-api-url", apiUrl);
    saveSocialSetting("fb-api-key", apiKey);
    saveSocialSetting("fb-api-key-header", apiKeyHeader);
    success("Pengaturan API video disimpan.");
  };

  return (
    <div className="mt-4 space-y-2 border-t border-border pt-3">
      <p className="text-[11px] font-medium">
        API Video Downloader
        <span className="ml-1 font-normal text-muted-foreground">
          (dipakai halaman Facebook)
        </span>
      </p>
      <FastInput
        placeholder="URL API eksternal (https://...)"
        value={apiUrl}
        onValueChange={setApiUrl}
        debounceMs={0}
        className="h-9 text-xs"
      />
      <div className="flex gap-2">
        <FastInput
          placeholder="API Key (opsional)"
          value={apiKey}
          onValueChange={setApiKey}
          debounceMs={0}
          className="h-9 text-xs"
        />
        <FastInput
          placeholder="Header key (default: x-api-key)"
          value={apiKeyHeader}
          onValueChange={setApiKeyHeader}
          debounceMs={0}
          className="h-9 text-xs"
        />
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={save}
        className="h-8 gap-1.5 text-xs"
      >
        <Check className="size-3.5" />
        Simpan API
      </Button>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        API menerima <code className="font-mono">POST</code> JSON{" "}
        <code className="font-mono">{'{ "url": "..." }'}</code> dan
        mengembalikan JSON berisi link <code className="font-mono">.mp4</code>.
        Permintaan dikirim dari aplikasi (bukan browser), jadi API tidak perlu
        mengizinkan CORS.
      </p>
    </div>
  );
}

/** Bagian "Akun Sosial" yang ditanam di halaman Settings. */
export default function SocialAccountsSection() {
  const links = useSocialLinks();

  return (
    <section className="md:col-span-12 space-y-3">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Pengaturan Akun
        </p>
        <h2 className="text-lg font-bold tracking-tight">Akun Sosial</h2>
        <p className="text-[11px] text-muted-foreground">
          Kaitkan akun GitHub dan Facebook-mu. Tautan ini dipakai ikon cepat di
          menu mobile.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <SocialAccountCard id="github" label="GitHub" icon={RiGithubFill}>
          <GithubProfilePreview username={githubUsername(links.github)} />
        </SocialAccountCard>

        <SocialAccountCard
          id="facebook"
          label="Facebook"
          icon={RiFacebookFill}
          note="Facebook tidak menyediakan API profil publik tanpa login OAuth, jadi yang disimpan adalah tautan profilmu."
        >
          <FacebookDownloaderSettings />
        </SocialAccountCard>
      </div>
    </section>
  );
}
