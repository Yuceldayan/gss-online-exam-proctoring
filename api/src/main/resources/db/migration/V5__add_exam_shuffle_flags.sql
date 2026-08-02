-- ===========================================================
-- V5: Sınav için soru/şık karıştırma flag'leri (kopya engelleme)
-- ===========================================================
-- Mevcut sınavlar için default TRUE — yeni sınavlarda da default TRUE.
-- Öğretmen istemezse sınav oluştururken FALSE seçebilir (sonraki feature).
-- ===========================================================

ALTER TABLE exams
    ADD COLUMN IF NOT EXISTS shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS shuffle_options   BOOLEAN NOT NULL DEFAULT TRUE;
