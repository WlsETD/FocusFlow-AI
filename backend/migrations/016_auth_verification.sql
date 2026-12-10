ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT true;
CREATE TABLE auth_tokens (
  token_hash text PRIMARY KEY CHECK (length(token_hash) = 64),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify', 'reset')),
  expires_at timestamptz NOT NULL
);
CREATE INDEX auth_tokens_user_id_idx ON auth_tokens(user_id);
