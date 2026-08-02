package com.yucel.gss_api.dto;

import java.time.LocalDateTime;

/**
 * Admin paneli için tek bir yüz kayıt satırı.
 * Foto byte'larını taşımıyoruz; admin UI ayrı /photos/{kind} endpoint'inden çeker.
 */
public class AdminFaceEnrollmentListItem {

    private Long id;
    private Long userId;
    private String username;
    private String status;          // "PENDING" / "APPROVED" / "REJECTED"
    private LocalDateTime enrolledAt;
    private Double crossMatchScore; // null olabilir (Python down idiyse)
    private boolean hasIdCard;
    private boolean hasSelfie;
    private Long moderatedByUserId;
    private LocalDateTime moderatedAt;
    private String moderationNote;

    public AdminFaceEnrollmentListItem() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public LocalDateTime getEnrolledAt() { return enrolledAt; }
    public void setEnrolledAt(LocalDateTime enrolledAt) { this.enrolledAt = enrolledAt; }

    public Double getCrossMatchScore() { return crossMatchScore; }
    public void setCrossMatchScore(Double crossMatchScore) { this.crossMatchScore = crossMatchScore; }

    public boolean isHasIdCard() { return hasIdCard; }
    public void setHasIdCard(boolean hasIdCard) { this.hasIdCard = hasIdCard; }

    public boolean isHasSelfie() { return hasSelfie; }
    public void setHasSelfie(boolean hasSelfie) { this.hasSelfie = hasSelfie; }

    public Long getModeratedByUserId() { return moderatedByUserId; }
    public void setModeratedByUserId(Long moderatedByUserId) { this.moderatedByUserId = moderatedByUserId; }

    public LocalDateTime getModeratedAt() { return moderatedAt; }
    public void setModeratedAt(LocalDateTime moderatedAt) { this.moderatedAt = moderatedAt; }

    public String getModerationNote() { return moderationNote; }
    public void setModerationNote(String moderationNote) { this.moderationNote = moderationNote; }
}
