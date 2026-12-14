ALTER TABLE users ADD COLUMN avatar text;
ALTER TABLE auth_tokens ADD COLUMN pending_email text;
CREATE UNIQUE INDEX one_pending_email_per_user ON auth_tokens(user_id) WHERE pending_email IS NOT NULL;
