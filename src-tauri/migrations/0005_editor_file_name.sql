ALTER TABLE editor_entries ADD COLUMN file_name TEXT;

UPDATE editor_entries
SET file_name = 'catatan-' || substr(id, 1, 8) || '.txt'
WHERE file_name IS NULL;
