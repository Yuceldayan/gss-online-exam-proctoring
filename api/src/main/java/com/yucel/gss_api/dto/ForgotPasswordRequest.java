package com.yucel.gss_api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Şifre sıfırlama talebi DTO'su.
 *
 * identifier alanı:
 *  - TEACHER/ADMIN için username
 *  - STUDENT için ise öğrenci numarası (zaten username=studentNumber kayıtlı)
 *
 * Backend (PasswordResetService) önce username olarak dener,
 * bulamazsa studentNumber olarak dener.
 */
public class ForgotPasswordRequest {

    @NotBlank(message = "Kullanıcı adı veya öğrenci numarası zorunludur")
    @Size(max = 50, message = "Çok uzun")
    public String identifier;
}