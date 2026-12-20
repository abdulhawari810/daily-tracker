import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

export const quranKeys = {
  all: ["quran"],
  surahs: ["quran", "surahs"],
  detail: (number) => ["quran", "surah", number],
};

/** Daftar surah: dari database; jika kosong, sinkron sekali dari API. */
export function useQuranSurahs() {
  return useQuery({
    queryKey: quranKeys.surahs,
    queryFn: async () => {
      const stored = (await api.get("/quran/surahs")).data;
      if (stored.length > 0) return stored;
      return (await api.post("/quran/sync")).data;
    },
    staleTime: Infinity,
    retry: false,
  });
}

/** Detail surah: dari database; jika belum ada ayat, ambil dari API lalu simpan. */
export function useQuranSurah(number) {
  return useQuery({
    queryKey: quranKeys.detail(number),
    queryFn: async () => {
      try {
        const stored = (await api.get(`/quran/surahs/${number}`)).data;
        if (stored.ayahs.length > 0) return stored;
      } catch {
        // belum tersimpan: lanjut ambil dari API
      }
      return (await api.post(`/quran/surahs/${number}/fetch`)).data;
    },
    enabled: Boolean(number),
    staleTime: Infinity,
    retry: false,
  });
}
