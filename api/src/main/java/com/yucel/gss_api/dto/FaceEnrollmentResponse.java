package com.yucel.gss_api.dto;

import java.time.LocalDateTime;

/**
 * Yüz kayıt sonrası dönen cevap.
 */
public class FaceEnrollmentResponse {

    private boolean ok;
    private LocalDateTime enrolledAt;
    private String message;

    public FaceEnrollmentResponse() {}

    public FaceEnrollmentResponse(boolean ok, LocalDateTime enrolledAt, String message) {
        this.ok = ok;
        this.enrolledAt = enrolledAt;
        this.message = message;
    }

    public boolean isOk() { return ok; }
    public LocalDateTime getEnrolledAt() { return enrolledAt; }
    public String getMessage() { return message; }

    public void setOk(boolean ok) { this.ok = ok; }
    public void setEnrolledAt(LocalDateTime enrolledAt) { this.enrolledAt = enrolledAt; }
    public void setMessage(String message) { this.message = message; }
}
