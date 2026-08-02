-- =====================================================================
-- V7: Yüz kayıt moderation alanları (Hafta 3 - Adım 3)
-- =====================================================================
-- 4 katmanlı identity binding:
--  Katman 1: Live capture only (frontend)
--  Katman 2: Kimlik kartı + selfie cross-match (Python servisi)
--  Katman 3: Admin moderation (bu migration ile etkin)
--  Katman 4: Sınav gating (FaceVerificationService NOT_APPROVED kontrolü)
--
-- Backward compatibility:
--  Mevcut kayıtların status=APPROVED olarak migrate edildi (devamlılık için).
--  Yeni kayıtlar default'tan PENDING olarak başlayacak.
-- =====================================================================

-- status: önce APPROVED default ile ekle (mevcut row'lar APPROVED olur),
-- sonra default'u PENDING'e çevir (yeni row'lar PENDING başlar).
ALTER TABLE face_enrollments
    ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'APPROVED';

ALTER TABLE face_enrollments
    ALTER COLUMN status SET DEFAULT 'PENDING';

-- Kimlik kartı fotosunun disk yolu (cross-match referansı)
ALTER TABLE face_enrollments
    ADD COLUMN id_card_path VARCHAR(1000);

-- Python servisinden gelen cross-match cosine similarity skoru.
-- 0.45+ otomatik "yüksek confidence" diye işaretlenir UI'da, ama admin son söz sahibi.
ALTER TABLE face_enrollments
    ADD COLUMN cross_match_score DOUBLE PRECISION;

-- Moderation kim/ne zaman/sebep
ALTER TABLE face_enrollments
    ADD COLUMN moderated_by_user_id BIGINT;

ALTER TABLE face_enrollments
    ADD CONSTRAINT fk_face_enrollment_moderator
        FOREIGN KEY (moderated_by_user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE face_enrollments
    ADD COLUMN moderated_at TIMESTAMP;

ALTER TABLE face_enrollments
    ADD COLUMN moderation_note VARCHAR(500);

-- Admin "pending listele" sorgusu için index
CREATE INDEX IF NOT EXISTS ix_face_enrollments_status
    ON face_enrollments(status);
