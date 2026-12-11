-- Separate login credentials from the optional messaging link on an email account.
ALTER TABLE users
  ADD COLUMN line_channel text,
  ADD COLUMN line_subject text,
  ALTER COLUMN email DROP NOT NULL,
  ALTER COLUMN password_hash DROP NOT NULL,
  ADD CONSTRAINT users_login_method CHECK (
    (email IS NOT NULL AND password_hash IS NOT NULL AND line_channel IS NULL AND line_subject IS NULL)
    OR (email IS NULL AND password_hash IS NULL AND line_channel IS NOT NULL AND line_subject IS NOT NULL
        AND role = 'student' AND NOT email_verified)
  );
CREATE UNIQUE INDEX users_active_line_key ON users(line_channel, line_subject) WHERE deleted_at IS NULL;
