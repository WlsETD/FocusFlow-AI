ALTER TABLE users DROP CONSTRAINT users_email_key;
CREATE UNIQUE INDEX users_active_email_key ON users (email) WHERE deleted_at IS NULL;
