CREATE TABLE course_question_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id uuid NOT NULL REFERENCES courses(id),
    question text NOT NULL,
    answer text NOT NULL,
    citations jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX course_question_history_lookup ON course_question_history(student_id, course_id, id DESC);
