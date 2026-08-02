CREATE TABLE IF NOT EXISTS exam_assignments (
    id BIGSERIAL PRIMARY KEY,
    exam_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    assigned_by_user_id BIGINT NOT NULL,

    assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    status VARCHAR(20) NOT NULL DEFAULT 'ASSIGNED',
    started_at TIMESTAMP NULL,
    submitted_at TIMESTAMP NULL,

    CONSTRAINT fk_exam_assignments_exam
        FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,

    CONSTRAINT fk_exam_assignments_student
        FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,

    CONSTRAINT fk_exam_assignments_assigned_by
        FOREIGN KEY (assigned_by_user_id) REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_exam_assignments_exam_student
ON exam_assignments (exam_id, student_id);

CREATE INDEX IF NOT EXISTS ix_exam_assignments_student
ON exam_assignments (student_id);

CREATE INDEX IF NOT EXISTS ix_exam_assignments_exam
ON exam_assignments (exam_id);