CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'personal',
    created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO workspaces (
    id, name, type, created_at
) VALUES (
    'default-personal',
    'Pribadi',
    'personal',
    datetime('now')
);

CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL
        DEFAULT 'default-personal',
    title TEXT NOT NULL,
    daily_note TEXT,
    status TEXT NOT NULL DEFAULT 'todo',
    priority TEXT NOT NULL DEFAULT 'medium',
    due_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    FOREIGN KEY (workspace_id)
        REFERENCES workspaces(id)
);

CREATE INDEX IF NOT EXISTS idx_tasks_workspace
    ON tasks(workspace_id, deleted_at);
