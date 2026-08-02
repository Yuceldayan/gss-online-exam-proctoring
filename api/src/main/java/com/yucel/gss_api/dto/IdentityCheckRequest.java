package com.yucel.gss_api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Kimlik doğrulama isteği — frontend webcam'den çekilen fotoyu base64 olarak gönderir.
 * Hafta 2: backend stub döner (match=true, score=0.95).
 * Hafta 3: Python servisi gerçek face_recognition match'i yapacak.
 */
public class IdentityCheckRequest {

    @NotNull(message = "examId zorunlu")
    private Long examId;

    /**
     * Base64 encoded JPEG image (data:image/jpeg;base64,... formatında olabilir,
     * service prefix'i temizliyor).
     */
    @NotBlank(message = "imageBase64 zorunlu")
    private String imageBase64;

    public Long getExamId() { return examId; }
    public void setExamId(Long examId) { this.examId = examId; }

    public String getImageBase64() { return imageBase64; }
    public void setImageBase64(String imageBase64) { this.imageBase64 = imageBase64; }
}
