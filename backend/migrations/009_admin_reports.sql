ALTER TABLE users DROP CONSTRAINT users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('student','teacher','admin'));
CREATE TABLE issue_reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  category text NOT NULL,
  impact text NOT NULL,
  description text NOT NULL,
  reply text,
  replied_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  replied_at timestamptz
);
CREATE INDEX issue_reports_user_idx ON issue_reports(user_id, id DESC);
