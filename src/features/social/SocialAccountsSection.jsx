import { RiGithubFill } from "@remixicon/react";

import { githubUsername, useSocialLinks } from "./socialLinks";
import { GithubProfilePreview, SocialAccountCard } from "./SocialAccountCard";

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
          Kaitkan akun GitHub-mu. Tautan ini dipakai ikon cepat di menu mobile.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <SocialAccountCard id="github" label="GitHub" icon={RiGithubFill}>
          <GithubProfilePreview username={githubUsername(links.github)} />
        </SocialAccountCard>
      </div>
    </section>
  );
}
