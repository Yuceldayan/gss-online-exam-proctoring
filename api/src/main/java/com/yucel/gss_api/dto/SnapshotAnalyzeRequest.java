package com.yucel.gss_api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Sınav süresince periyodik webcam snapshot analizi için istek payload'u.
 *
 * Hafta 4 Adım 2 — Continuous Proctoring:
 *  Frontend her N saniyede bir webcam'den bir frame alır, base64 olarak yollar.
 *  Backend bunu Python servisine iletir, kayıtlı yüzle karşılaştırır.
 *
 * Faz 2 v3 — Ses metrikleri eklendi (opsiyonel):
 *  Frontend Web Audio API ile mikrofon dB seviyesini ölçer ve snapshot ile birlikte gönderir.
 *  Null ise ses analizi yapılmaz.
 */
public class SnapshotAnalyzeRequest {

    @NotNull
    private Long sessionId;

    @NotBlank
    private String liveImageBase64;

    // Faz 2 v3 — Ses metrikleri (opsiyonel)
    private Double audioLevelDb;
    private Double audioRms;

    public Long getSessionId() {
        return sessionId;
    }

    public void setSessionId(Long sessionId) {
        this.sessionId = sessionId;
    }

    public String getLiveImageBase64() {
        return liveImageBase64;
    }

    public void setLiveImageBase64(String liveImageBase64) {
        this.liveImageBase64 = liveImageBase64;
    }

    public Double getAudioLevelDb() {
        return audioLevelDb;
    }

    public void setAudioLevelDb(Double audioLevelDb) {
        this.audioLevelDb = audioLevelDb;
    }

    public Double getAudioRms() {
        return audioRms;
    }

    public void setAudioRms(Double audioRms) {
        this.audioRms = audioRms;
    }
}