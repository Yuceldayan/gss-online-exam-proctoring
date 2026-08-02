package com.yucel.gss_api.dto;

/**
 * Kimlik doğrulama response.
 * - match: yüz eşleşti mi?
 * - score: 0.0-1.0 (1.0 = tam eşleşme)
 * - threshold: kabul eşiği
 * - reason: match=false ise sebep ("NO_FACE", "MULTIPLE_FACES", "LOW_SCORE", "NOT_ENROLLED")
 *
 * Hafta 2 stub: her zaman match=true, score=0.95.
 */
public class IdentityCheckResponse {

    private boolean match;
    private double score;
    private double threshold;
    private String reason;
    private boolean stub; // ✅ Hafta 2'de true — frontend dev modunda uyarı gösterebilir

    public IdentityCheckResponse() {}

    public IdentityCheckResponse(boolean match, double score, double threshold, String reason, boolean stub) {
        this.match = match;
        this.score = score;
        this.threshold = threshold;
        this.reason = reason;
        this.stub = stub;
    }

    public boolean isMatch() { return match; }
    public double getScore() { return score; }
    public double getThreshold() { return threshold; }
    public String getReason() { return reason; }
    public boolean isStub() { return stub; }

    public void setMatch(boolean match) { this.match = match; }
    public void setScore(double score) { this.score = score; }
    public void setThreshold(double threshold) { this.threshold = threshold; }
    public void setReason(String reason) { this.reason = reason; }
    public void setStub(boolean stub) { this.stub = stub; }
}
