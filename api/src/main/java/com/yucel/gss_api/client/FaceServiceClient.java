package com.yucel.gss_api.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.*;

@Component
public class FaceServiceClient {

    private static final Logger log = LoggerFactory.getLogger(FaceServiceClient.class);

    private final RestClient restClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public FaceServiceClient(
            @Value("${face.service.url:http://localhost:8000}") String baseUrl,
            @Value("${face.service.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${face.service.read-timeout-ms:10000}") int readTimeoutMs
    ) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        factory.setReadTimeout(Duration.ofMillis(readTimeoutMs));

        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .defaultHeader("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                .build();

        log.info("FaceServiceClient initialized: baseUrl={}, connectTimeout={}ms, readTimeout={}ms",
                baseUrl, connectTimeoutMs, readTimeoutMs);
    }

    public VerifyResult verify(String referenceB64, String liveB64) {
        Map<String, Object> payload = Map.of(
                "reference_image_base64", referenceB64,
                "live_image_base64", liveB64
        );

        try {
            Map<?, ?> body = restClient.post()
                    .uri("/verify")
                    .body(payload)
                    .retrieve()
                    .body(Map.class);

            if (body == null || body.get("score") == null) {
                throw new FaceServiceUnavailableException(
                        "Yüz tanıma servisinden geçersiz cevap.");
            }
            double score = ((Number) body.get("score")).doubleValue();
            return new VerifyResult(score);

        } catch (HttpClientErrorException e) {
            String detail = extractDetail(e.getResponseBodyAsString());
            log.warn("Face service 4xx: status={} detail={}", e.getStatusCode().value(), detail);
            throw new FaceServiceClientException(e.getStatusCode().value(), detail);

        } catch (RestClientException e) {
            log.error("Face service unreachable: {}", e.getMessage());
            throw new FaceServiceUnavailableException(
                    "Yüz tanıma servisine ulaşılamadı.");
        }
    }

    public AnalyzeResult analyze(
            String referenceB64,
            String liveB64,
            Long sessionId,
            Double audioLevelDb,
            Double audioRms
    ) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("reference_image_base64", referenceB64);
        payload.put("live_image_base64", liveB64);

        if (sessionId != null) {
            payload.put("session_id", sessionId);
        }
        if (audioLevelDb != null) {
            payload.put("audio_level_db", audioLevelDb);
        }
        if (audioRms != null) {
            payload.put("audio_rms", audioRms);
        }

        try {
            Map<?, ?> body = restClient.post()
                    .uri("/analyze")
                    .body(payload)
                    .retrieve()
                    .body(Map.class);

            if (body == null) {
                throw new FaceServiceUnavailableException(
                        "Yüz tanıma servisinden boş cevap (/analyze).");
            }

            // ── Yüz alanları ──
            int faceCount = asInt(body.get("face_count"), 0);
            boolean faceVisible = asBool(body.get("face_visible"), false);
            double identityScore = asDouble(body.get("identity_score"), 0.0);
            boolean identityMatch = asBool(body.get("identity_match"), false);
            double threshold = asDouble(body.get("threshold"), 0.5);
            String reason = body.get("reason") != null ? body.get("reason").toString() : null;

            // ── Yüz kalitesi ──
            FaceQuality faceQuality = null;
            Object fqObj = body.get("face_quality");
            if (fqObj instanceof Map<?, ?> fqMap) {
                faceQuality = new FaceQuality(
                        asDouble(fqMap.get("blur_score"), 0.0),
                        asDouble(fqMap.get("brightness"), 0.0),
                        asDouble(fqMap.get("face_size_ratio"), 0.0),
                        asBool(fqMap.get("is_acceptable"), true),
                        parseStringList(fqMap.get("issues"))
                );
            }

            // ── Nesne tespiti ──
            boolean phoneDetected = asBool(body.get("phone_detected"), false);
            double phoneConfidence = asDouble(body.get("phone_confidence"), 0.0);
            boolean tabletDetected = asBool(body.get("tablet_detected"), false);
            double tabletConfidence = asDouble(body.get("tablet_confidence"), 0.0);
            boolean laptopDetected = asBool(body.get("laptop_detected"), false);
            double laptopConfidence = asDouble(body.get("laptop_confidence"), 0.0);
            boolean headphonesDetected = asBool(body.get("headphones_detected"), false);
            double headphonesConfidence = asDouble(body.get("headphones_confidence"), 0.0);

            // ── Gaze detection (Faz 2 v3) ──
            boolean gazeLookingDown = asBool(body.get("gaze_looking_down"), false);
            boolean gazeLookingAway = asBool(body.get("gaze_looking_away"), false);

            // ── Ses analizi ──
            boolean audioAnomaly = asBool(body.get("audio_anomaly"), false);
            String audioAnomalyType = body.get("audio_anomaly_type") != null
                    ? body.get("audio_anomaly_type").toString() : null;
            double audioLevelResult = asDouble(body.get("audio_level_db"), -100.0);
            double audioAvgLevel = asDouble(body.get("audio_avg_level_db"), -100.0);
            int audioSpikeCount = asInt(body.get("audio_spike_count"), 0);
            int audioSeverity = asInt(body.get("audio_severity"), 0);

            return new AnalyzeResult(
                    faceCount, faceVisible, identityScore, identityMatch, threshold, reason,
                    faceQuality,
                    phoneDetected, phoneConfidence,
                    tabletDetected, tabletConfidence,
                    laptopDetected, laptopConfidence,
                    headphonesDetected, headphonesConfidence,
                    gazeLookingDown, gazeLookingAway,
                    audioAnomaly, audioAnomalyType, audioLevelResult,
                    audioAvgLevel, audioSpikeCount, audioSeverity
            );

        } catch (HttpClientErrorException e) {
            String detail = extractDetail(e.getResponseBodyAsString());
            log.warn("Face service /analyze 4xx: status={} detail={}",
                    e.getStatusCode().value(), detail);
            throw new FaceServiceClientException(e.getStatusCode().value(), detail);

        } catch (RestClientException e) {
            log.error("Face service /analyze unreachable: {}", e.getMessage());
            throw new FaceServiceUnavailableException(
                    "Yüz tanıma servisine ulaşılamadı (/analyze).");
        }
    }

    public AnalyzeResult analyze(String referenceB64, String liveB64) {
        return analyze(referenceB64, liveB64, null, null, null);
    }

    public void cleanupSession(Long sessionId) {
        try {
            restClient.delete()
                    .uri("/session/{id}", sessionId)
                    .retrieve()
                    .toBodilessEntity();
            log.info("Session {} cleanup completed on face service", sessionId);
        } catch (Exception e) {
            log.warn("Session {} cleanup failed (non-critical): {}", sessionId, e.getMessage());
        }
    }

    public boolean isHealthy() {
        try {
            Map<?, ?> body = restClient.get()
                    .uri("/health")
                    .retrieve()
                    .body(Map.class);
            return body != null && Boolean.TRUE.equals(body.get("model_loaded"));
        } catch (Exception e) {
            log.warn("Face service health check failed: {}", e.getMessage());
            return false;
        }
    }

    // ============== helpers ==============

    private String extractDetail(String body) {
        if (body == null || body.isEmpty()) return "Bilinmeyen hata";
        try {
            JsonNode node = objectMapper.readTree(body);
            JsonNode detail = node.get("detail");
            if (detail != null && detail.isTextual()) return detail.asText();
            if (detail != null) return detail.toString();
            return body;
        } catch (Exception e) {
            return body;
        }
    }

    private int asInt(Object v, int def) {
        if (v instanceof Number n) return n.intValue();
        if (v instanceof String s) {
            try { return Integer.parseInt(s); } catch (NumberFormatException ignored) {}
        }
        return def;
    }

    private double asDouble(Object v, double def) {
        if (v instanceof Number n) return n.doubleValue();
        if (v instanceof String s) {
            try { return Double.parseDouble(s); } catch (NumberFormatException ignored) {}
        }
        return def;
    }

    private boolean asBool(Object v, boolean def) {
        if (v instanceof Boolean b) return b;
        if (v instanceof String s) return Boolean.parseBoolean(s);
        return def;
    }

    @SuppressWarnings("unchecked")
    private List<String> parseStringList(Object v) {
        if (v instanceof List<?> list) {
            List<String> result = new ArrayList<>();
            for (Object item : list) {
                if (item != null) result.add(item.toString());
            }
            return result;
        }
        return List.of();
    }

    // ============== inner types ==============

    public record VerifyResult(double score) {}

    public record FaceQuality(
            double blurScore,
            double brightness,
            double faceSizeRatio,
            boolean isAcceptable,
            List<String> issues
    ) {}

    public record AnalyzeResult(
            // Yüz
            int faceCount,
            boolean faceVisible,
            double identityScore,
            boolean identityMatch,
            double threshold,
            String reason,
            FaceQuality faceQuality,
            // Nesneler
            boolean phoneDetected,
            double phoneConfidence,
            boolean tabletDetected,
            double tabletConfidence,
            boolean laptopDetected,
            double laptopConfidence,
            boolean headphonesDetected,
            double headphonesConfidence,
            // Gaze detection (Faz 2 v3)
            boolean gazeLookingDown,
            boolean gazeLookingAway,
            // Ses
            boolean audioAnomaly,
            String audioAnomalyType,
            double audioLevelDb,
            double audioAvgLevelDb,
            int audioSpikeCount,
            int audioSeverity
    ) {}

    public static class FaceServiceClientException extends RuntimeException {
        private final int statusCode;

        public FaceServiceClientException(int statusCode, String message) {
            super(message);
            this.statusCode = statusCode;
        }

        public int getStatusCode() { return statusCode; }
        public int getStatus() { return statusCode; }
    }

    public static class FaceServiceUnavailableException extends RuntimeException {
        public FaceServiceUnavailableException(String message) {
            super(message);
        }
    }
}