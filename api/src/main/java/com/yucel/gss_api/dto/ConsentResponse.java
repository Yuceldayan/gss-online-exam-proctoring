package com.yucel.gss_api.dto;

import java.time.LocalDateTime;

public class ConsentResponse {

    private Long id;
    private Long examId;
    private String consentTextVersion;
    private LocalDateTime acceptedAt;

    public ConsentResponse() {}

    public ConsentResponse(Long id, Long examId, String consentTextVersion, LocalDateTime acceptedAt) {
        this.id = id;
        this.examId = examId;
        this.consentTextVersion = consentTextVersion;
        this.acceptedAt = acceptedAt;
    }

    public Long getId() { return id; }
    public Long getExamId() { return examId; }
    public String getConsentTextVersion() { return consentTextVersion; }
    public LocalDateTime getAcceptedAt() { return acceptedAt; }

    public void setId(Long id) { this.id = id; }
    public void setExamId(Long examId) { this.examId = examId; }
    public void setConsentTextVersion(String consentTextVersion) { this.consentTextVersion = consentTextVersion; }
    public void setAcceptedAt(LocalDateTime acceptedAt) { this.acceptedAt = acceptedAt; }
}
