package com.yucel.gss_api.dto;

import java.time.LocalDateTime;

/**
 * Hafta 5 — Teacher Risk Overview
 *
 * Bir sınavdaki tek bir öğrencinin risk özeti.
 * Birden fazla session'ı varsa risk skorları toplanmış, event'leri birleştirilmiştir.
 *
 * Status (server-side hesaplanır — frontend mantığı yok):
 *   NORMAL          → 0..49     yeşil
 *   SUSPICIOUS      → 50..99    sarı   (ŞÜPHELİ)
 *   HIGH_RISK       → 100..149  turuncu (YÜKSEK RİSK)
 *   CHEATING_LIKELY → 150+      kırmızı (KOPYA İHTİMALİ)
 */
public class StudentRiskRowDto {

    private Long studentId;
    private String username;
    private int riskScore;
    private int eventCount;
    private int sessionCount;
    private LocalDateTime lastEventAt;
    private String status;

    public StudentRiskRowDto() {}

    public Long getStudentId() { return studentId; }
    public void setStudentId(Long studentId) { this.studentId = studentId; }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public int getRiskScore() { return riskScore; }
    public void setRiskScore(int riskScore) { this.riskScore = riskScore; }

    public int getEventCount() { return eventCount; }
    public void setEventCount(int eventCount) { this.eventCount = eventCount; }

    public int getSessionCount() { return sessionCount; }
    public void setSessionCount(int sessionCount) { this.sessionCount = sessionCount; }

    public LocalDateTime getLastEventAt() { return lastEventAt; }
    public void setLastEventAt(LocalDateTime lastEventAt) { this.lastEventAt = lastEventAt; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}