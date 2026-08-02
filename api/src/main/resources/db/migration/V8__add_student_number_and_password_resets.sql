-- V8__add_student_number_and_password_resets.sql
-- Hafta 7 — Öğrenci numarası + Şifre sıfırlama talep akışı
--
-- Değişiklikler:
--   1) users.student_number  → STUDENT rolü için unique. ADMIN/TEACHER'da NULL kalır.
--      Partial unique index kullanıyoruz; NULL'lar çakışma saymaz.
--   2) users.full_name       → "Ahmet Yılmaz" gibi görüntü adı. Unique DEĞİL.
--   3) password_reset_requests → kullanıcının şifre sıfırlama talebi
--      Admin onayladığında şifre 123456'ya reset edilir.

-- ============================================================
-- 1) users tablosuna yeni alanlar
-- ============================================================
ALTER TABLE users ADD COLUMN student_number VARCHAR(50);
ALTER TABLE users ADD COLUMN full_name      VARCHAR(100);

-- Partial unique: sadece NULL olmayan değerler unique sayılır.
-- Bu sayede ADMIN/TEACHER için NULL kalır; sadece STUDENT'lar arasında
-- öğrenci numarası benzersizliği zorlanır.
CREATE UNIQUE INDEX uk_users_student_number
    ON users(student_number)
    WHERE student_number IS NOT NULL;

-- ============================================================
-- 2) password_reset_requests tablosu
-- ============================================================
CREATE TABLE password_reset_requests (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       NOT NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    requested_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    processed_by    BIGINT,
    processed_at    TIMESTAMPTZ,
    note            VARCHAR(500),

    CONSTRAINT fk_prr_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_prr_processed_by
        FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_prr_status
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

CREATE INDEX idx_prr_user_id      ON password_reset_requests(user_id);
CREATE INDEX idx_prr_status       ON password_reset_requests(status);
CREATE INDEX idx_prr_requested_at ON password_reset_requests(requested_at DESC);