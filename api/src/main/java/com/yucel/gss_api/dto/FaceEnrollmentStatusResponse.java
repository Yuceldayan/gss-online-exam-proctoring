package com.yucel.gss_api.dto;

import java.time.LocalDateTime;

/**
 * "Yüz kaydım var mı, hangi durumda?" sorusunun cevabı.
 *
 * Hafta 3 (Adım 3) ile eklendi:
 *  - status: PENDING / APPROVED / REJECTED (kayıt yoksa null)
 *  - crossMatchScore: kimlik kartı vs selfie skoru (öğrenciye gösterilebilir)
 *  - moderationNote: REJECTED ise admin'in yazdığı sebep (öğrenci görür)
 *
 * Frontend (StudentProfile + ExamLobby) bu cevaba göre uygun UI gösterir:
 *  - enrolled=false → "Kayıt yok, başvur"
 *  - status=PENDING → "Admin onayını bekliyor"
 *  - status=APPROVED → "Onaylı, sınava girebilirsin"
 *  - status=REJECTED → "Reddedildi: {note}, yeniden başvur"
 */
public class FaceEnrollmentStatusResponse {

    private boolean enrolled;
    private String status;            // "PENDING" / "APPROVED" / "REJECTED" / null
    private LocalDateTime enrolledAt;
    private String embeddingVersion;
    private Double crossMatchScore;
    private String moderationNote;

    public FaceEnrollmentStatusResponse() {}

    public FaceEnrollmentStatusResponse(
            boolean enrolled,
            String status,
            LocalDateTime enrolledAt,
            String embeddingVersion,
            Double crossMatchScore,
            String moderationNote
    ) {
        this.enrolled = enrolled;
        this.status = status;
        this.enrolledAt = enrolledAt;
        this.embeddingVersion = embeddingVersion;
        this.crossMatchScore = crossMatchScore;
        this.moderationNote = moderationNote;
    }

    public boolean isEnrolled() { return enrolled; }
    public String getStatus() { return status; }
    public LocalDateTime getEnrolledAt() { return enrolledAt; }
    public String getEmbeddingVersion() { return embeddingVersion; }
    public Double getCrossMatchScore() { return crossMatchScore; }
    public String getModerationNote() { return moderationNote; }

    public void setEnrolled(boolean enrolled) { this.enrolled = enrolled; }
    public void setStatus(String status) { this.status = status; }
    public void setEnrolledAt(LocalDateTime enrolledAt) { this.enrolledAt = enrolledAt; }
    public void setEmbeddingVersion(String embeddingVersion) { this.embeddingVersion = embeddingVersion; }
    public void setCrossMatchScore(Double crossMatchScore) { this.crossMatchScore = crossMatchScore; }
    public void setModerationNote(String moderationNote) { this.moderationNote = moderationNote; }
}
