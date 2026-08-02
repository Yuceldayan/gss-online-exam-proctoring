ALTER TABLE users
ADD COLUMN IF NOT EXISTS profile_photo_url VARCHAR(500);


CREATE TABLE IF NOT EXISTS proctoring_consents (
    id BIGSERIAL PRIMARY KEY,

    user_id BIGINT NOT NULL,
    exam_id BIGINT NOT NULL,

    consent_text_version VARCHAR(50) NOT NULL,
    accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    ip_address VARCHAR(100),
    user_agent TEXT,

    CONSTRAINT fk_proctoring_consents_user
        FOREIGN KEY (user_id) REFERENCES users(id),

    CONSTRAINT fk_proctoring_consents_exam
        FOREIGN KEY (exam_id) REFERENCES exams(id)
);


CREATE TABLE IF NOT EXISTS proctoring_frames (
    id BIGSERIAL PRIMARY KEY,

    session_id BIGINT NOT NULL,
    sequence_no INTEGER NOT NULL,

    file_path VARCHAR(1000) NOT NULL,
    captured_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_proctoring_frames_session
        FOREIGN KEY (session_id) REFERENCES proctoring_sessions(id)
);


ALTER TABLE proctoring_events
ADD COLUMN IF NOT EXISTS confidence_score DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS risk_delta INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS metadata JSONB,
ADD COLUMN IF NOT EXISTS frame_id BIGINT,
ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;


DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_proctoring_events_frame'
    ) THEN
        ALTER TABLE proctoring_events
        ADD CONSTRAINT fk_proctoring_events_frame
        FOREIGN KEY (frame_id) REFERENCES proctoring_frames(id);
    END IF;
END $$;