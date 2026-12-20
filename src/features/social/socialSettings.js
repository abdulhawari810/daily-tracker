// Pengaturan integrasi sosial (API downloader, repo GitHub terpilih),
// disimpan di localStorage perangkat.
import { useEffect, useState } from "react";

const STORAGE_KEY = "daily-tracker.social-settings";

export function getSocialSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSocialSetting(id, value) {
  const all = getSocialSettings();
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
  window.dispatchEvent(new CustomEvent("social-settings-changed"));
}

/** Hook reaktif: ikut berubah saat pengaturan disimpan dari halaman lain. */
export function useSocialSettings() {
  const [settings, setSettings] = useState(getSocialSettings);

  useEffect(() => {
    const refresh = () => setSettings(getSocialSettings());
    window.addEventListener("social-settings-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("social-settings-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  return settings;
}
