CREATE TABLE IF NOT EXISTS schedules (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL DEFAULT 'default-personal',
    title TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL DEFAULT 'event',
    location TEXT,
    event_date TEXT NOT NULL,
    start_time TEXT,
    end_time TEXT,
    is_all_day INTEGER NOT NULL DEFAULT 0,
    is_completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
);

CREATE INDEX IF NOT EXISTS idx_schedules_date
    ON schedules(workspace_id, event_date, deleted_at);

CREATE TABLE IF NOT EXISTS finance_accounts (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL DEFAULT 'default-personal',
    name TEXT NOT NULL,
    institution TEXT NOT NULL,
    account_type TEXT NOT NULL DEFAULT 'bank',
    account_number TEXT,
    balance INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
);

INSERT OR IGNORE INTO finance_accounts (
    id, workspace_id, name, institution, account_type, account_number, balance, created_at, updated_at
) VALUES (
    'acc-cash-default',
    'default-personal',
    'Dompet Tunai',
    'Tunai (IDR)',
    'cash',
    NULL,
    0,
    datetime('now'),
    datetime('now')
);

CREATE TABLE IF NOT EXISTS finance_transactions (
    id TEXT PRIMARY KEY NOT NULL,
    workspace_id TEXT NOT NULL DEFAULT 'default-personal',
    account_id TEXT NOT NULL,
    target_account_id TEXT,
    tx_type TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    amount INTEGER NOT NULL,
    tx_date TEXT NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id),
    FOREIGN KEY (account_id) REFERENCES finance_accounts(id)
);

CREATE INDEX IF NOT EXISTS idx_finance_tx_date
    ON finance_transactions(workspace_id, tx_date, deleted_at);
