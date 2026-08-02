package com.yucel.gss_api.entity;

/**
 * Şifre sıfırlama talebinin durumu.
 *
 * PENDING  → öğrenci/kullanıcı talep oluşturdu, admin bekliyor
 * APPROVED → admin onayladı, kullanıcı şifresi 123456'ya reset edildi
 * REJECTED → admin talebi reddetti (note ile sebep açıklanabilir)
 */
public enum PasswordResetStatus {
    PENDING,
    APPROVED,
    REJECTED
}