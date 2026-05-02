-- Contact person per client (used in email salutation)
ALTER TABLE clients ADD COLUMN contact_name  TEXT;
ALTER TABLE clients ADD COLUMN contact_email TEXT;
ALTER TABLE clients ADD COLUMN contact_phone TEXT;
