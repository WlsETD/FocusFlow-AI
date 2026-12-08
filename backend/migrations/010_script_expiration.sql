ALTER TABLE short_scripts ADD COLUMN lesson_id uuid REFERENCES lessons(id);
ALTER TABLE short_scripts ADD COLUMN expires_at timestamptz;
