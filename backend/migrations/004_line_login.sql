CREATE TABLE line_identities (
    channel_id text NOT NULL,
    subject text NOT NULL,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    linked_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (channel_id, subject),
    UNIQUE (channel_id, user_id)
);

CREATE TABLE line_login_attempts (
    state_hash text PRIMARY KEY,
    verifier text NOT NULL,
    nonce text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX line_login_attempts_expiry_idx ON line_login_attempts(expires_at);

CREATE TABLE line_link_tickets (
    token_hash text PRIMARY KEY,
    channel_id text NOT NULL,
    subject text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX line_link_tickets_expiry_idx ON line_link_tickets(expires_at);
