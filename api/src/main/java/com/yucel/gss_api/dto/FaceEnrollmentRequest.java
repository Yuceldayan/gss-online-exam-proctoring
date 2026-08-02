package com.yucel.gss_api.dto;

import jakarta.validation.constraints.NotBlank;

/**
 * Yüz kayıt başvurusu — Hafta 3 ile 2 fotoya geçti (kimlik kartı + selfie).
 *
 * Akış:
 *  1. Frontend kameradan kimlik kartını çeker → idCardImageBase64
 *  2. Frontend kameradan selfie çeker → selfieImageBase64
 *  3. Backend Python servisinde ikisinin yüzünü cross-match yapar
 *  4. Kayıt PENDING durumunda admin onayına gönderilir
 *
 * Base64 formatları: ham veya "data:image/...;base64,..." prefix'i kabul edilir.
 */
public class FaceEnrollmentRequest {

    @NotBlank(message = "idCardImageBase64 zorunlu")
    private String idCardImageBase64;

    @NotBlank(message = "selfieImageBase64 zorunlu")
    private String selfieImageBase64;

    public FaceEnrollmentRequest() {}

    public String getIdCardImageBase64() { return idCardImageBase64; }
    public void setIdCardImageBase64(String idCardImageBase64) { this.idCardImageBase64 = idCardImageBase64; }

    public String getSelfieImageBase64() { return selfieImageBase64; }
    public void setSelfieImageBase64(String selfieImageBase64) { this.selfieImageBase64 = selfieImageBase64; }
}
