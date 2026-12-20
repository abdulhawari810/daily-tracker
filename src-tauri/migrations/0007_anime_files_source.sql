-- Dua sumber file: "saved" (Saved Messages) dan "gudang" (channel Gudang Pribadi).
ALTER TABLE anime_files ADD COLUMN source TEXT NOT NULL DEFAULT 'saved';

-- message id hanya unik per peer, jadi index lama (tanpa source) harus diganti.
DROP INDEX IF EXISTS idx_anime_files_message;

CREATE UNIQUE INDEX IF NOT EXISTS idx_anime_files_message
    ON anime_files(source, telegram_message_id)
    WHERE telegram_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_anime_files_source_library
    ON anime_files(source, anime_title, season, episode);
