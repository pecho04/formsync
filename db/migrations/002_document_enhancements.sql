-- Add granular status, partial note, and custom-doc flag to documents
ALTER TABLE documents ADD COLUMN status TEXT NOT NULL DEFAULT 'missing';
ALTER TABLE documents ADD COLUMN partial_note TEXT;
ALTER TABLE documents ADD COLUMN is_custom INTEGER NOT NULL DEFAULT 0;

-- Migrate existing binary received flag → new status field
UPDATE documents SET status = 'received' WHERE received = 1;
