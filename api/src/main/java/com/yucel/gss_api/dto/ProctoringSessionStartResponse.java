package com.yucel.gss_api.dto;

public class ProctoringSessionStartResponse {

    private Long sessionId;

    public ProctoringSessionStartResponse() {
    }

    public ProctoringSessionStartResponse(Long sessionId) {
        this.sessionId = sessionId;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public void setSessionId(Long sessionId) {
        this.sessionId = sessionId;
    }
}