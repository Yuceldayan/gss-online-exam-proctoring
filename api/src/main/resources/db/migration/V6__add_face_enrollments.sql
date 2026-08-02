-- =====================================================================
-- V6: Yüz tanıma kayıt tablosu (Hafta 2)
-- =====================================================================
-- Her kullanıcının referans yüz embedding'i + foto yolu burada tutulur.
-- Hafta 2'de Python servisi yok, embedding alanı NULL kalabilir.
-- Hafta 3'te Python'dan gelen 128-d / 512-d float vektör byte[] olarak yazılır.
-- =====================================================================

CREATE TABLE IF NOT EXISTS face_enrollments (
    id                BIGSERIAL PRIMARY KEY,
    user_id           BIGINT NOT NULL UNIQUE,
    embedding         BYTEA,
    embedding_version VARCHAR(20),
    photo_path        VARCHAR(1000),
    quality_score     DOUBLE PRECISION,
    enrolled_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_face_enrollments_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_face_enrollments_user ON face_enrollments(user_id);
