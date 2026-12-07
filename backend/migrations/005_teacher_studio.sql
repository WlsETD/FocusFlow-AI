CREATE TABLE short_scripts (
  id uuid PRIMARY KEY,
  course_id uuid NOT NULL REFERENCES courses(id),
  title text NOT NULL,
  body text NOT NULL,
  youtube_id text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_review','approved','rejected')),
  review_note text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES users(id),
  reviewed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status = 'draft' OR youtube_id IS NOT NULL)
);
CREATE INDEX short_scripts_course_idx ON short_scripts(course_id, status);
