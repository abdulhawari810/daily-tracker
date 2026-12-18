CREATE TABLE IF NOT EXISTS editor_entries (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_editor_entries_created
    ON editor_entries(created_at);
