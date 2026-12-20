// Struktur hierarki library Anime: Anime -> Season -> Episode.
// Semua fungsi murni (tanpa React) supaya mudah dites dan dipakai ulang.

export const UNSORTED_TITLE = "Unsorted";

export const SOURCE_ORDER = ["saved", "gudang"];

export const SOURCE_LABELS = {
  saved: "Saved Messages",
  gudang: "Gudang Pribadi",
};

/** Kelompokkan baris anime_files (dari SQLite) menjadi pohon 3 level. */
export function groupAnimeFiles(files) {
  const byTitle = new Map();

  for (const file of files || []) {
    const title =
      String(file.animeTitle || "").trim() || UNSORTED_TITLE;

    let anime = byTitle.get(title);
    if (!anime) {
      anime = {
        title,
        seasons: new Map(),
        episodeCount: 0,
        totalSize: 0,
        cover: null,
        updatedAt: 0,
      };
      byTitle.set(title, anime);
    }

    const seasonNumber = Number.isFinite(file.season) ? file.season : 1;
    let season = anime.seasons.get(seasonNumber);
    if (!season) {
      season = { season: seasonNumber, files: [] };
      anime.seasons.set(seasonNumber, season);
    }
    season.files.push(file);

    anime.episodeCount += 1;
    anime.totalSize += file.fileSize || 0;
    anime.updatedAt = Math.max(
      anime.updatedAt,
      Date.parse(file.uploadedAt || "") || 0,
    );

    // Cover memakai file yang punya thumbnail di Telegram, utamakan video.
    if (file.telegramMessageId) {
      const coverIsNotVideo = anime.cover && anime.cover.fileType !== "video";
      if (!anime.cover || (coverIsNotVideo && file.fileType === "video")) {
        anime.cover = file;
      }
    }
  }

  return [...byTitle.values()]
    .map((anime) => ({
      ...anime,
      seasons: [...anime.seasons.values()]
        .map((season) => ({
          ...season,
          files: [...season.files].sort(compareEpisodes),
        }))
        .sort((a, b) => a.season - b.season),
    }))
    .sort(compareAnime);
}

function compareEpisodes(a, b) {
  const ea = a.episode ?? Number.MAX_SAFE_INTEGER;
  const eb = b.episode ?? Number.MAX_SAFE_INTEGER;
  if (ea !== eb) return ea - eb;
  return String(a.fileNameAsli || "").localeCompare(
    String(b.fileNameAsli || ""),
  );
}

function compareAnime(a, b) {
  if (a.title === UNSORTED_TITLE) return 1;
  if (b.title === UNSORTED_TITLE) return -1;
  return a.title.localeCompare(b.title, "id", { sensitivity: "base" });
}

/** Daftar episode yang bisa diputar (video/audio + punya pesan Telegram). */
export function playableFiles(files) {
  return (files || []).filter(
    (file) =>
      (file.fileType === "video" || file.fileType === "audio") &&
      file.telegramMessageId,
  );
}

/** Bentuk item yang diharapkan komponen VideoPlayer. */
export function fileToVideo(file) {
  return {
    messageId: file.telegramMessageId,
    kind: file.fileType === "image" ? "photo" : "video",
    title: `${file.animeTitle}${file.episode != null ? ` · E${file.episode}` : ""}`,
    duration: 0,
    size: file.fileSize,
    mimeType: null,
    fileName: file.fileNameAsli,
    source: file.source || "saved",
  };
}

export function episodeLabel(file) {
  return file.episode == null ? "Episode ?" : `Episode ${file.episode}`;
}
