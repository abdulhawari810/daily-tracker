import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Book,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { FastInput } from "@/components/ui/fast-input";
import { useToast } from "@/components/ui/toast";
import { useQuranSurah, useQuranSurahs } from "./useQuran";

const ARABIC_FONT = {
  fontFamily:
    "'Noto Naskh Arabic', 'Scheherazade New', 'Traditional Arabic', serif",
};

const PAGE_SIZE = 20;

function revelationLabel(value) {
  if (!value) return "-";
  const lower = value.toLowerCase();
  if (
    lower.includes("mekah") ||
    lower.includes("makki") ||
    lower.includes("makkah")
  )
    return "Makki";
  if (lower.includes("madinah") || lower.includes("madani")) return "Madani";
  return value;
}

export default function QuranPage() {
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [revelationFilter, setRevelationFilter] = useState("all");
  const [ayahFilter, setAyahFilter] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const { success, error: errorToast } = useToast();

  const surahsQuery = useQuranSurahs();
  const detailQuery = useQuranSurah(selected);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setAyahFilter("");
  }, [selected]);

  const filteredSurahs = useMemo(() => {
    const list = surahsQuery.data || [];
    const q = search.trim().toLowerCase();
    return list.filter((surah) => {
      if (
        revelationFilter !== "all" &&
        revelationLabel(surah.revelation) !== revelationFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        surah.nameLatin.toLowerCase().includes(q) ||
        (surah.meaning || "").toLowerCase().includes(q) ||
        String(surah.number) === q
      );
    });
  }, [surahsQuery.data, search, revelationFilter]);

  const copyAyah = async (surah, ayah) => {
    const text = `${ayah.textArabic}\n\n${ayah.translation}\n(QS. ${surah.nameLatin}: ${ayah.ayah})`;
    try {
      await navigator.clipboard.writeText(text);
      success(`Ayat ${ayah.ayah} disalin.`);
    } catch {
      errorToast("Gagal menyalin ayat.");
    }
  };

  const detail = detailQuery.data;

  // Filter nomor ayat di detail surah.
  const ayahQuery = ayahFilter.trim();
  const filteredAyahs = detail
    ? ayahQuery
      ? detail.ayahs.filter((ayah) => String(ayah.ayah) === ayahQuery)
      : detail.ayahs
    : [];
  // Saat memfilter, tampilkan semua hasil; jika tidak, bertahap per halaman.
  const shownAyahs = ayahQuery
    ? filteredAyahs
    : filteredAyahs.slice(0, visibleCount);

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Ibadah
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Al-Qur'an</h1>
        <p className="text-xs text-muted-foreground">
          Teks Arab dan terjemahan Indonesia. Data diambil dari API lalu
          tersimpan di perangkat.
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,380px)_1fr]">
        {/* Daftar surah */}
        <section className={selected ? "hidden lg:block" : ""}>
          <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-20 flex flex-col border-b border-border bg-background pb-2">
            <div className="mb-5 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <FastInput
                  placeholder="Cari surah..."
                  value={search}
                  onValueChange={setSearch}
                  debounceMs={0}
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <span className="shrink-0 rounded-lg border border-border bg-card px-2 py-1 text-[10px] font-medium text-muted-foreground">
                {filteredSurahs.length} surah
              </span>
            </div>

            {/* Filter asal turunnya surah */}
            <div className="mb-2 flex items-center gap-1">
              {[
                { id: "all", label: "Semua" },
                { id: "Makki", label: "Makki" },
                { id: "Madani", label: "Madani" },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setRevelationFilter(chip.id)}
                  aria-pressed={revelationFilter === chip.id}
                  className={`rounded-lg border px-2.5 py-1 text-[10px] font-medium transition-colors ${
                    revelationFilter === chip.id
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {surahsQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-10 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Memuat daftar surah...
            </div>
          ) : surahsQuery.isError ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-4 py-6 text-center text-xs text-muted-foreground">
              Gagal memuat surah:{" "}
              {String(surahsQuery.error?.message || surahsQuery.error)}
              <div className="mt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => surahsQuery.refetch()}
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw className="size-3.5" />
                  Coba lagi
                </Button>
              </div>
            </div>
          ) : (
            <ul className="space-y-1.5 pr-0.5 lg:max-h-[calc(100vh-16rem)] lg:overflow-y-auto lg:overscroll-contain">
              {filteredSurahs.map((surah) => (
                <li key={surah.number}>
                  <button
                    type="button"
                    onClick={() => setSelected(surah.number)}
                    className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                      selected === surah.number
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card hover:border-foreground/40"
                    }`}
                  >
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold tabular-nums ${
                        selected === surah.number
                          ? "border-background/40"
                          : "border-border bg-muted"
                      }`}
                    >
                      {surah.number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">
                        {surah.nameLatin}
                      </span>
                      <span
                        className={`block text-[10px] ${
                          selected === surah.number
                            ? "opacity-75"
                            : "text-muted-foreground"
                        }`}
                      >
                        {revelationLabel(surah.revelation)} · {surah.verses}{" "}
                        Verses
                      </span>
                    </span>
                    <span
                      dir="rtl"
                      style={ARABIC_FONT}
                      className="shrink-0 text-lg leading-none"
                    >
                      {surah.nameArabic}
                    </span>
                  </button>
                </li>
              ))}
              {filteredSurahs.length === 0 && (
                <li className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                  Surah tidak ditemukan.
                </li>
              )}
            </ul>
          )}
        </section>

        {/* Detail surah */}
        <section className={selected ? "" : "hidden lg:block"}>
          {!selected ? (
            <div className="flex h-full min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card px-5 py-14 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl border border-border bg-muted">
                <Book className="size-6" />
              </div>
              <h2 className="text-sm font-semibold">Pilih surah</h2>
              <p className="max-w-sm text-xs text-muted-foreground">
                Klik salah satu surah di kiri untuk membaca teks Arab dan
                terjemahannya.
              </p>
            </div>
          ) : detailQuery.isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card py-14 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Mengambil surah dari API...
            </div>
          ) : detailQuery.isError ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center text-xs text-muted-foreground">
              Gagal memuat surah:{" "}
              {String(detailQuery.error?.message || detailQuery.error)}
              <div className="mt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => detailQuery.refetch()}
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw className="size-3.5" />
                  Coba lagi
                </Button>
              </div>
            </div>
          ) : detail ? (
            <div className="space-y-3">
              {/* Toolbar detail (sticky): kembali · filter ayat · prev/next surah */}
              <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-20 -mx-1 flex flex-wrap items-center gap-1.5 border-b border-border bg-background px-1 py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected(null)}
                  className="h-8 gap-1.5 px-2 text-xs lg:hidden"
                >
                  <ArrowLeft className="size-3.5" />
                  Daftar
                </Button>

                <div className="min-w-32 flex-1">
                  <FastInput
                    placeholder="Filter nomor ayat..."
                    value={ayahFilter}
                    onValueChange={setAyahFilter}
                    debounceMs={0}
                    inputMode="numeric"
                    className="h-8 text-xs"
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={detail.surah.number <= 1}
                  onClick={() => setSelected(detail.surah.number - 1)}
                  aria-label="Surah sebelumnya"
                  className="h-8 gap-1 px-2 text-[11px]"
                >
                  <ChevronLeft className="size-3.5" />
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={detail.surah.number >= 114}
                  onClick={() => setSelected(detail.surah.number + 1)}
                  aria-label="Surah berikutnya"
                  className="h-8 gap-1 px-2 text-[11px]"
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>

              {/* Header surah */}
              <div className="rounded-2xl border border-border bg-foreground p-5 text-background">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1 text-xs">
                    <p>
                      Surah:{" "}
                      <span className="font-bold">
                        {detail.surah.nameLatin}
                      </span>
                    </p>
                    <p className="opacity-80">
                      Arti: {detail.surah.meaning || "-"}
                    </p>
                    <p className="opacity-80">Verses: {detail.surah.verses}</p>
                    <p className="opacity-80">
                      Revealed in: {revelationLabel(detail.surah.revelation)}
                    </p>
                  </div>
                  <p
                    dir="rtl"
                    style={ARABIC_FONT}
                    className="shrink-0 text-2xl leading-relaxed"
                  >
                    {detail.surah.nameArabic}
                  </p>
                </div>
              </div>

              {/* Daftar ayat */}
              {shownAyahs.length === 0 && ayahQuery && (
                <p className="rounded-2xl border border-dashed border-border bg-card px-4 py-8 text-center text-xs text-muted-foreground">
                  Ayat nomor {ayahQuery} tidak ditemukan di surah ini.
                </p>
              )}
              {shownAyahs.map((ayah) => (
                <article
                  key={ayah.ayah}
                  className="rounded-2xl border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex size-6 items-center justify-center rounded-full border border-border bg-muted text-[10px] font-bold tabular-nums">
                      {ayah.ayah}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyAyah(detail.surah, ayah)}
                      aria-label={`Salin ayat ${ayah.ayah}`}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Copy className="size-3.5" />
                    </button>
                  </div>

                  <p
                    dir="rtl"
                    lang="ar"
                    style={ARABIC_FONT}
                    className="mt-3 text-right text-2xl leading-[2.2]"
                  >
                    {ayah.textArabic}
                  </p>

                  <div className="my-3 border-t border-border" />

                  <p className="text-[18px] font-medium leading-relaxed">
                    {ayah.translation}
                  </p>
                </article>
              ))}

              {!ayahQuery && visibleCount < detail.ayahs.length && (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setVisibleCount((count) => count + PAGE_SIZE)
                    }
                    className="text-xs"
                  >
                    Muat lebih banyak ({detail.ayahs.length - visibleCount} ayat
                    lagi)
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
