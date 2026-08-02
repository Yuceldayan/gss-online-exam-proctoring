package com.yucel.gss_api.dto;

import java.util.ArrayList;
import java.util.List;

/**
 * Webcam snapshot analizinin sonucu.
 *
 *  - faceCount        : ekrandaki yüz sayısı (0 = yok, 1 = normal, 2+ = anormal)
 *  - faceVisible      : faceCount > 0
 *  - identityScore    : kayıtlı yüzle cosine similarity (0-1, sadece tek yüz varsa)
 *  - identityMatch    : identityScore >= eşik
 *  - threshold        : Python servisinin uyguladığı eşik
 *  - anomalies        : tespit edilen anomaly tipleri (FACE_MISSING, MULTI_FACE,
 *                       IDENTITY_MISMATCH, PHONE_DETECTED, TABLET_DETECTED,
 *                       LAPTOP_DETECTED, HEADPHONES_DETECTED)
 *  - reason           : Python'dan gelen ek açıklama (no_face_in_reference vb.)
 *
 * Faz 2 — Şüpheli nesne detayları:
 *   phoneDetected / phoneConfidence
 *   tabletDetected / tabletConfidence
 *   headphonesDetected / headphonesConfidence
 *
 * Faz 2 v3 — Yeni alanlar:
 *   laptopDetected / laptopConfidence
 *   Yüz kalitesi (blurScore, brightness, faceSizeRatio, faceQualityAcceptable, faceQualityIssues)
 *   Ses analizi (audioAnomaly, audioAnomalyType, audioLevelDb, audioAvgLevelDb, audioSpikeCount, audioSeverity)
 */
public class SnapshotAnalyzeResponse {

    private int faceCount;
    private boolean faceVisible;
    private double identityScore;
    private boolean identityMatch;
    private double threshold;
    private List<String> anomalies = new ArrayList<>();
    private String reason;

    // Faz 2 — Şüpheli nesne tespit detayları
    private boolean phoneDetected;
    private double phoneConfidence;
    private boolean tabletDetected;
    private double tabletConfidence;
    private boolean headphonesDetected;
    private double headphonesConfidence;

    // Faz 2 v3 — Laptop tespiti
    private boolean laptopDetected;
    private double laptopConfidence;

    // Faz 2 v3 — Yüz kalitesi
    private Double blurScore;
    private Double brightness;
    private Double faceSizeRatio;
    private boolean faceQualityAcceptable = true;
    private List<String> faceQualityIssues;

    // Faz 2 v3 — Ses analizi
    private boolean audioAnomaly;
    private String audioAnomalyType;
    private double audioLevelDb = -100.0;
    private double audioAvgLevelDb = -100.0;
    private int audioSpikeCount;
    private int audioSeverity;

    // Faz 2 v3 — Baş pozisyonu / bakış yönü (gaze detection)
    private boolean gazeLookingDown;
    private boolean gazeLookingAway;

    public SnapshotAnalyzeResponse() {}

    // ─── Yüz tespiti ───

    public int getFaceCount() { return faceCount; }
    public void setFaceCount(int faceCount) { this.faceCount = faceCount; }

    public boolean isFaceVisible() { return faceVisible; }
    public void setFaceVisible(boolean faceVisible) { this.faceVisible = faceVisible; }

    public double getIdentityScore() { return identityScore; }
    public void setIdentityScore(double identityScore) { this.identityScore = identityScore; }

    public boolean isIdentityMatch() { return identityMatch; }
    public void setIdentityMatch(boolean identityMatch) { this.identityMatch = identityMatch; }

    public double getThreshold() { return threshold; }
    public void setThreshold(double threshold) { this.threshold = threshold; }

    public List<String> getAnomalies() { return anomalies; }
    public void setAnomalies(List<String> anomalies) { this.anomalies = anomalies; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    // ─── Phone ───

    public boolean isPhoneDetected() { return phoneDetected; }
    public void setPhoneDetected(boolean phoneDetected) { this.phoneDetected = phoneDetected; }

    public double getPhoneConfidence() { return phoneConfidence; }
    public void setPhoneConfidence(double phoneConfidence) { this.phoneConfidence = phoneConfidence; }

    // ─── Tablet ───

    public boolean isTabletDetected() { return tabletDetected; }
    public void setTabletDetected(boolean tabletDetected) { this.tabletDetected = tabletDetected; }

    public double getTabletConfidence() { return tabletConfidence; }
    public void setTabletConfidence(double tabletConfidence) { this.tabletConfidence = tabletConfidence; }

    // ─── Headphones ───

    public boolean isHeadphonesDetected() { return headphonesDetected; }
    public void setHeadphonesDetected(boolean headphonesDetected) { this.headphonesDetected = headphonesDetected; }

    public double getHeadphonesConfidence() { return headphonesConfidence; }
    public void setHeadphonesConfidence(double headphonesConfidence) { this.headphonesConfidence = headphonesConfidence; }

    // ─── Faz 2 v3 — Laptop ───

    public boolean isLaptopDetected() { return laptopDetected; }
    public void setLaptopDetected(boolean laptopDetected) { this.laptopDetected = laptopDetected; }

    public double getLaptopConfidence() { return laptopConfidence; }
    public void setLaptopConfidence(double laptopConfidence) { this.laptopConfidence = laptopConfidence; }

    // ─── Faz 2 v3 — Yüz kalitesi ───

    public Double getBlurScore() { return blurScore; }
    public void setBlurScore(Double blurScore) { this.blurScore = blurScore; }

    public Double getBrightness() { return brightness; }
    public void setBrightness(Double brightness) { this.brightness = brightness; }

    public Double getFaceSizeRatio() { return faceSizeRatio; }
    public void setFaceSizeRatio(Double faceSizeRatio) { this.faceSizeRatio = faceSizeRatio; }

    public boolean isFaceQualityAcceptable() { return faceQualityAcceptable; }
    public void setFaceQualityAcceptable(boolean faceQualityAcceptable) { this.faceQualityAcceptable = faceQualityAcceptable; }

    public List<String> getFaceQualityIssues() { return faceQualityIssues; }
    public void setFaceQualityIssues(List<String> faceQualityIssues) { this.faceQualityIssues = faceQualityIssues; }

    // ─── Faz 2 v3 — Ses analizi ───

    public boolean isAudioAnomaly() { return audioAnomaly; }
    public void setAudioAnomaly(boolean audioAnomaly) { this.audioAnomaly = audioAnomaly; }

    public String getAudioAnomalyType() { return audioAnomalyType; }
    public void setAudioAnomalyType(String audioAnomalyType) { this.audioAnomalyType = audioAnomalyType; }

    public double getAudioLevelDb() { return audioLevelDb; }
    public void setAudioLevelDb(double audioLevelDb) { this.audioLevelDb = audioLevelDb; }

    public double getAudioAvgLevelDb() { return audioAvgLevelDb; }
    public void setAudioAvgLevelDb(double audioAvgLevelDb) { this.audioAvgLevelDb = audioAvgLevelDb; }

    public int getAudioSpikeCount() { return audioSpikeCount; }
    public void setAudioSpikeCount(int audioSpikeCount) { this.audioSpikeCount = audioSpikeCount; }

    public int getAudioSeverity() { return audioSeverity; }
    public void setAudioSeverity(int audioSeverity) { this.audioSeverity = audioSeverity; }

    // ─── Faz 2 v3 — Gaze detection ───

    public boolean isGazeLookingDown() { return gazeLookingDown; }
    public void setGazeLookingDown(boolean gazeLookingDown) { this.gazeLookingDown = gazeLookingDown; }

    public boolean isGazeLookingAway() { return gazeLookingAway; }
    public void setGazeLookingAway(boolean gazeLookingAway) { this.gazeLookingAway = gazeLookingAway; }
}