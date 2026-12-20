CREATE TABLE IF NOT EXISTS anime_files (
    id TEXT PRIMARY KEY NOT NULL,
    telegram_message_id INTEGER,
    telegram_file_id TEXT,
    file_name_asli TEXT NOT NULL,
    anime_title TEXT NOT NULL DEFAULT 'Unsorted',
    season INTEGER NOT NULL DEFAULT 1,
    episode INTEGER,
    file_type TEXT NOT NULL DEFAULT 'video',
    file_size INTEGER NOT NULL DEFAULT 0,
    thumbnail_path TEXT,
    uploaded_at TEXT NOT NULL
);

-- Satu pesan Telegram hanya boleh tercatat sekali (migrasi file lama idempotent).
CREATE UNIQUE INDEX IF NOT EXISTS idx_anime_files_message
    ON anime_files(telegram_message_id)
    WHERE telegram_message_id IS NOT NULL;

-- Dipakai untuk tampilan hierarki Anime -> Season -> Episode.
CREATE INDEX IF NOT EXISTS idx_anime_files_library
    ON anime_files(anime_title, season, episode);

CREATE INDEX IF NOT EXISTS idx_anime_files_uploaded
    ON anime_files(uploaded_at);
