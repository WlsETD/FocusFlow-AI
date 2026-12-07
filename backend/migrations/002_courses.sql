CREATE TABLE courses (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES users(id),
    slug text NOT NULL UNIQUE,
    catalog_order bigint GENERATED ALWAYS AS IDENTITY,
    title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 60),
    description text NOT NULL DEFAULT '' CHECK (length(description) <= 200),
    category text NOT NULL DEFAULT '課程',
    provider text NOT NULL DEFAULT '',
    hidden_from_catalog boolean NOT NULL DEFAULT false,
    status text NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
    created_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz
);
CREATE INDEX courses_owner_idx ON courses(owner_id) WHERE deleted_at IS NULL;

CREATE TABLE lessons (
    id uuid PRIMARY KEY,
    course_id uuid NOT NULL REFERENCES courses(id),
    position bigint GENERATED ALWAYS AS IDENTITY,
    legacy_number integer,
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    segments jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(segments) = 'array'),
    estimated boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (course_id, legacy_number)
);
CREATE INDEX lessons_course_order_idx ON lessons(course_id, position);

CREATE TABLE enrollments (
    id uuid PRIMARY KEY,
    course_id uuid NOT NULL REFERENCES courses(id),
    student_id uuid NOT NULL REFERENCES users(id),
    status text NOT NULL CHECK (status IN ('active', 'revoked')),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (course_id, student_id)
);
CREATE INDEX enrollments_student_idx ON enrollments(student_id, status, course_id);

CREATE TABLE enrollment_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    enrollment_id uuid NOT NULL REFERENCES enrollments(id),
    actor_id uuid NOT NULL REFERENCES users(id),
    status text NOT NULL CHECK (status IN ('active', 'revoked')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX enrollment_events_enrollment_idx ON enrollment_events(enrollment_id);

CREATE TABLE lesson_progress (
    student_id uuid NOT NULL REFERENCES users(id),
    lesson_id uuid NOT NULL REFERENCES lessons(id),
    last_played_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    PRIMARY KEY (student_id, lesson_id)
);
CREATE INDEX lesson_progress_lesson_idx ON lesson_progress(lesson_id);
