ALTER TABLE courses ADD COLUMN access_mode text NOT NULL DEFAULT 'assigned' CHECK (access_mode IN ('assigned','open'));
