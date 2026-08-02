package com.yucel.gss_api.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Kullanıcının yüz tanıma için kayıt edilmiş referans verisi.
 *
 * Hafta 3 (Adım 3) güncellemesi — 4 katmanlı identity binding için yeni alanlar:
 *  - status: PENDING/APPROVED/REJECTED (admin moderation)
 *  - idCardPath: kimlik kartı fotosunun yolu (cross-match referansı)
 *  - crossMatchScore: Python servisinden gelen kimlik vs selfie cosine skoru (audit/UI)
 *  - moderatedByUserId / moderatedAt / moderationNote: kim/ne zaman/neden onayladı/reddetti
 *
 * embedding alanı şimdilik null kalmaya devam ediyor — verify akışında her seferinde
 * Python'a foto gönderildiği için disk üzerinde tutmaya gerek kalmıyor. İleride
 * performans optimizasyonu olarak embedding cache kullanılabilir.
 */
@Entity
@Table(name = "face_enrollments")
public class FaceEnrollment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, unique = true)
    private Long userId;

    @Column(name = "embedding")
    private byte[] embedding;

    @Column(name = "embedding_version", length = 20)
    private String embeddingVersion;

    /** Selfie / referans yüz fotosu yolu */
    @Column(name = "photo_path", length = 1000)
    private String photoPath;

    /** Kimlik kartı fotosu yolu (Hafta 3 ile eklendi) */
    @Column(name = "id_card_path", length = 1000)
    private String idCardPath;

    @Column(name = "quality_score")
    private Double qualityScore;

    /** Kimlik kartı yüzü vs selfie cosine similarity (Python servisinden) */
    @Column(name = "cross_match_score")
    private Double crossMatchScore;

    @Column(name = "enrolled_at", nullable = false)
    private LocalDateTime enrolledAt;

    /** Moderation status — default PENDING (DB level), enum string olarak yazılır */
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private FaceEnrollmentStatus status = FaceEnrollmentStatus.PENDING;

    /** Onaylayan / reddeden admin user id */
    @Column(name = "moderated_by_user_id")
    private Long moderatedByUserId;

    @Column(name = "moderated_at")
    private LocalDateTime moderatedAt;

    /** Red sebebi (admin not'u) */
    @Column(name = "moderation_note", length = 500)
    private String moderationNote;

    @PrePersist
    public void prePersist() {
        if (enrolledAt == null) enrolledAt = LocalDateTime.now();
        if (status == null) status = FaceEnrollmentStatus.PENDING;
    }

    // ===== getters / setters =====

    public Long getId() { return id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public byte[] getEmbedding() { return embedding; }
    public void setEmbedding(byte[] embedding) { this.embedding = embedding; }

    public String getEmbeddingVersion() { return embeddingVersion; }
    public void setEmbeddingVersion(String embeddingVersion) { this.embeddingVersion = embeddingVersion; }

    public String getPhotoPath() { return photoPath; }
    public void setPhotoPath(String photoPath) { this.photoPath = photoPath; }

    public String getIdCardPath() { return idCardPath; }
    public void setIdCardPath(String idCardPath) { this.idCardPath = idCardPath; }

    public Double getQualityScore() { return qualityScore; }
    public void setQualityScore(Double qualityScore) { this.qualityScore = qualityScore; }

    public Double getCrossMatchScore() { return crossMatchScore; }
    public void setCrossMatchScore(Double crossMatchScore) { this.crossMatchScore = crossMatchScore; }

    public LocalDateTime getEnrolledAt() { return enrolledAt; }
    public void setEnrolledAt(LocalDateTime enrolledAt) { this.enrolledAt = enrolledAt; }

    public FaceEnrollmentStatus getStatus() { return status; }
    public void setStatus(FaceEnrollmentStatus status) { this.status = status; }

    public Long getModeratedByUserId() { return moderatedByUserId; }
    public void setModeratedByUserId(Long moderatedByUserId) { this.moderatedByUserId = moderatedByUserId; }

    public LocalDateTime getModeratedAt() { return moderatedAt; }
    public void setModeratedAt(LocalDateTime moderatedAt) { this.moderatedAt = moderatedAt; }

    public String getModerationNote() { return moderationNote; }
    public void setModerationNote(String moderationNote) { this.moderationNote = moderationNote; }
}
