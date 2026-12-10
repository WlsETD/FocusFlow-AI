ALTER TABLE line_login_attempts ADD COLUMN bind_user_id uuid REFERENCES users(id) ON DELETE CASCADE;
