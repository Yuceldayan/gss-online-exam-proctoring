package com.yucel.gss_api.entity;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Şifre sıfırlama talebi.
 *
 * Akış:
 *  1) Kullanıcı /api/auth/forgot-password endpoint'ine username/studentNumber yollar
 *  2) Backend bu tabloya PENDING bir kayıt atar
 *  3) Admin /api/admin/password-resets ile bekleyen talepleri görür
 *  4) Onaylarsa: ilgili kullanıcının şifresi 123456'ya reset edilir, status=APPROVED
 *  5) Reddederse: status=REJECTED + note doldurulur
 *
 * V8 migration ile birlikte gelir (password_reset_requests tablosu).
 */
@Entity
@Table(name = "password_reset_requests")
public class PasswordResetRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Talebi yapan kullanıcı
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PasswordResetStatus status = PasswordResetStatus.PENDING;

    @Column(name = "requested_at", nullable = false)
    private Instant requestedAt;

    // Onaylayan/reddeden admin (NULL = henüz işlem yapılmadı)
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "processed_by")
    private User processedBy;

    @Column(name = "processed_at")
    private Instant processedAt;

    @Column(length = 500)
    private String note;

    @PrePersist
    public void prePersist() {
        if (requestedAt == null) requestedAt = Instant.now();
        if (status == null)      status = PasswordResetStatus.PENDING;
    }

    // ---------------- getters/setters ----------------

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public PasswordResetStatus getStatus() { return status; }
    public void setStatus(PasswordResetStatus status) { this.status = status; }

    public Instant getRequestedAt() { return requestedAt; }
    public void setRequestedAt(Instant requestedAt) { this.requestedAt = requestedAt; }

    public User getProcessedBy() { return processedBy; }
    public void setProcessedBy(User processedBy) { this.processedBy = processedBy; }

    public Instant getProcessedAt() { return processedAt; }
    public void setProcessedAt(Instant processedAt) { this.processedAt = processedAt; }

    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
}