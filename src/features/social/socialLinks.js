// Pengelola tautan akun sosial (GitHub / Facebook), disimpan di localStorage.
import { useEffect, useState } from "react";

const STORAGE_KEY = "daily-tracker.social-links";

const BASES = {
  github: "https://github.com",
  facebook: "https://facebook.com",
};

export function getSocialLinks() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSocialLink(id, value) {
  const all = getSocialLinks();
  const trimmed = (value || "").trim();
  if (trimmed) {
    all[id] = trimmed;
  } else {
    delete all[id];
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // abaikan
  }
  window.dispatchEvent(new CustomEvent("social-links-changed"));
}

/** Ubah username atau URL menjadi URL profil lengkap. */
export function profileUrl(id, value) {
  const base = BASES[id] || "";
  const trimmed = (value || "").trim();
  if (!trimmed) return base;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${base}/${trimmed.replace(/^@/, "")}`;
}

/** Ambil username GitHub dari nilai tersimpan (username atau URL). */
export function githubUsername(value) {
  const trimmed = (value || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      return url.pathname.split("/").filter(Boolean)[0] || "";
    } catch {
      return "";
    }
  }
  return trimmed.replace(/^@/, "").split(/[\s/?#]/)[0];
}

/** Hook reaktif: ikut berubah saat tautan disimpan dari halaman lain. */
export function useSocialLinks() {
  const [links, setLinks] = useState(getSocialLinks);

  useEffect(() => {
    const refresh = () => setLinks(getSocialLinks());
    window.addEventListener("social-links-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("social-links-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  return links;
}
