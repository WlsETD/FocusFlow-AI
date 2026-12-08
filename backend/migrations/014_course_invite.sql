ALTER TABLE courses DROP CONSTRAINT courses_access_mode_check;
ALTER TABLE courses ADD CONSTRAINT courses_access_mode_check CHECK (access_mode IN ('assigned','open','invite'));
ALTER TABLE courses ADD COLUMN invite_code text UNIQUE;
