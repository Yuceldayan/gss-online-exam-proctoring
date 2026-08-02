CREATE TABLE IF NOT EXISTS proctoring_sessions (
    id BIGSERIAL PRIMARY KEY,
    exam_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    started_at TIMESTAMP NOT NULL,
    ended_at TIMESTAMP NULL,
    risk_score INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS proctoring_events (
    id BIGSERIAL PRIMARY KEY,
    session_id BIGINT NOT NULL,
    exam_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    event_type VARCHAR(255) NOT NULL,
    event_time TIMESTAMP NOT NULL,
    severity INTEGER DEFAULT 10,
    metadata TEXT
);