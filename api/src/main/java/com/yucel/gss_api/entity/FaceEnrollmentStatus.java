package com.yucel.gss_api.entity;

/**
 * Yüz kayıt moderation status'u.
 *
 * Hafta 3 ile eklendi (4 katmanlı identity binding'in 3. katmanı):
 *  - PENDING:  Öğrenci kaydetti, admin onayı bekleniyor.
 *  - APPROVED: Admin onayladı, sınavlara girebilir.
 *  - REJECTED: Admin reddetti (note ile sebep), öğrenci yeniden başvurabilir.
 */
public enum FaceEnrollmentStatus {
    PENDING,
    APPROVED,
    REJECTED
}
