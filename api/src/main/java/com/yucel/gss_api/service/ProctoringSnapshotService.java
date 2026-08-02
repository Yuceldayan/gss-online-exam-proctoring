package com.yucel.gss_api.service;

import com.yucel.gss_api.client.FaceServiceClient;
import com.yucel.gss_api.dto.SnapshotAnalyzeRequest;
import com.yucel.gss_api.dto.SnapshotAnalyzeResponse;
import com.yucel.gss_api.entity.FaceEnrollment;
import com.yucel.gss_api.entity.FaceEnrollmentStatus;
import com.yucel.gss_api.entity.ProctoringEvent;
import com.yucel.gss_api.entity.ProctoringSession;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.exception.ConflictException;
import com.yucel.gss_api.exception.ForbiddenException;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.proctoring.ProctoringEventType;
import com.yucel.gss_api.proctoring.ProctoringSeverity;
import com.yucel.gss_api.repository.FaceEnrollmentRepository;
import com.yucel.gss_api.repository.ProctoringEventRepository;
import com.yucel.gss_api.repository.ProctoringSessionRepository;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.security.SecurityUtil;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

/**
 * Sınav süresince webcam snapshot analizinin business logic'i.
 *
 * Akış:
 *   1) Frontend snapshot atar (sessionId + liveImageBase64)
 *   2) Session ownership doğrulanır, session açık mı kontrol edilir
 *   3) Kullanıcının APPROVED face_enrollment'ı bulunur (kayıtlı selfie referansı)
 *   4) Disk'ten selfie yüklenip base64'e çevrilir
 *   5) Python /analyze çağrılır (referans + live)
 *   6) Anomaly tespit edilir:
 *        - face_count == 0  → FACE_MISSING                (severity 20)
 *        - face_count > 1   → MULTI_FACE                  (severity 40)
 *        - face_count == 1 && !identity_match → IDENTITY_MISMATCH (severity 50)
 *        - phone_detected      → PHONE_DETECTED           (severity 40)
 *        - tablet_detected     → TABLET_DETECTED          (severity 40)
 *        - laptop_detected     → LAPTOP_DETECTED          (severity 40)  Faz 2 v3
 *        - headphones_detected → HEADPHONES_DETECTED      (severity 20)
 *        - gaze_looking_down   → GAZE_DOWN_SUSPICIOUS     (severity 15)  Faz 2 v3
 *        - gaze_looking_away   → GAZE_AWAY_SUSPICIOUS     (severity 10)  Faz 2 v3
 *        - audio_anomaly       → AUDIO_SPIKE / AUDIO_SUSTAINED_NOISE / AUDIO_MIC_OFF (severity 10-20) Faz 2 v3
 *
 *   7) Her anomaly proctoring_events tablosuna kaydedilir + session risk_score artar
 *   8) Sonuç frontend'e döner
 */
@Service
public class ProctoringSnapshotService {

    private static final Logger log = LoggerFactory.getLogger(ProctoringSnapshotService.class);

    // Cooldown: aynı event tipi art arda her snapshot'ta yazılmasın (saniye)
    private static final int GAZE_COOLDOWN_SECONDS = 30;
    private static final int AUDIO_COOLDOWN_SECONDS = 30;

    private final ProctoringSessionRepository sessionRepository;
    private final ProctoringEventRepository eventRepository;
    private final FaceEnrollmentRepository faceEnrollmentRepository;
    private final UserRepository userRepository;
    private final FaceServiceClient faceServiceClient;

    public ProctoringSnapshotService(
            ProctoringSessionRepository sessionRepository,
            ProctoringEventRepository eventRepository,
            FaceEnrollmentRepository faceEnrollmentRepository,
            UserRepository userRepository,
            FaceServiceClient faceServiceClient
    ) {
        this.sessionRepository = sessionRepository;
        this.eventRepository = eventRepository;
        this.faceEnrollmentRepository = faceEnrollmentRepository;
        this.userRepository = userRepository;
        this.faceServiceClient = faceServiceClient;
    }

    @Transactional
    public SnapshotAnalyzeResponse analyzeSnapshot(SnapshotAnalyzeRequest request) {
        User user = currentUser();

        ProctoringSession session = sessionRepository.findById(request.getSessionId())
                .orElseThrow(() -> new NotFoundException("Proctoring oturumu bulunamadı."));

        // Ownership + session açık olmalı
        if (!session.getStudentId().equals(user.getId())) {
            throw new ForbiddenException("Bu oturum size ait değil.");
        }
        if (session.getEndedAt() != null) {
            throw new ConflictException("Oturum kapatılmış, snapshot kabul edilmiyor.");
        }

        // Kayıtlı (APPROVED) yüz kaydı olmalı
        FaceEnrollment enrollment = faceEnrollmentRepository.findByUserId(user.getId())
                .orElseThrow(() -> new ConflictException(
                        "Yüz kaydınız bulunamadı. Profilden kayıt yapın."
                ));

        if (enrollment.getStatus() != FaceEnrollmentStatus.APPROVED) {
            throw new ConflictException(
                    "Yüz kaydınız henüz onaylanmamış. Status=" + enrollment.getStatus()
            );
        }

        // Referans selfie diskten oku → base64
        String referenceBase64;
        try {
            Path selfiePath = Paths.get(enrollment.getPhotoPath());
            byte[] bytes = Files.readAllBytes(selfiePath);
            referenceBase64 = Base64.getEncoder().encodeToString(bytes);
        } catch (IOException e) {
            log.error("Referans selfie okunamadı: {}", enrollment.getPhotoPath(), e);
            throw new ConflictException("Referans foto okunamadı: " + e.getMessage());
        }

        // Live image — data URL prefix'ini kırp (varsa)
        String liveBase64 = stripDataUrlPrefix(request.getLiveImageBase64());

        // Python servisine yönlendir
        FaceServiceClient.AnalyzeResult result;
        try {
            result = faceServiceClient.analyze(referenceBase64, liveBase64);
        } catch (FaceServiceClient.FaceServiceClientException e) {
            log.warn("Snapshot analyze 4xx for user={} session={}: status={} detail={}",
                    user.getId(), session.getId(), e.getStatus(), e.getMessage());
            SnapshotAnalyzeResponse resp = new SnapshotAnalyzeResponse();
            resp.setReason("face_service_error: " + e.getStatus());
            return resp;
        } catch (FaceServiceClient.FaceServiceUnavailableException e) {
            log.error("Snapshot analyze: Python service unavailable", e);
            SnapshotAnalyzeResponse resp = new SnapshotAnalyzeResponse();
            resp.setReason("face_service_unavailable");
            return resp;
        }

        // Anomaly tespiti + event kaydı
        List<String> anomalies = detectAndPersistAnomalies(session, user.getId(), result);

        // Yanıt
        SnapshotAnalyzeResponse response = new SnapshotAnalyzeResponse();
        response.setFaceCount(result.faceCount());
        response.setFaceVisible(result.faceVisible());
        response.setIdentityScore(result.identityScore());
        response.setIdentityMatch(result.identityMatch());
        response.setThreshold(result.threshold());
        response.setAnomalies(anomalies);
        response.setReason(result.reason());

        // Nesne tespitleri
        response.setPhoneDetected(result.phoneDetected());
        response.setPhoneConfidence(result.phoneConfidence());
        response.setTabletDetected(result.tabletDetected());
        response.setTabletConfidence(result.tabletConfidence());
        response.setHeadphonesDetected(result.headphonesDetected());
        response.setHeadphonesConfidence(result.headphonesConfidence());
        response.setLaptopDetected(result.laptopDetected());
        response.setLaptopConfidence(result.laptopConfidence());

        // Yüz kalitesi (FaceQuality record'undan çek)
        if (result.faceQuality() != null) {
            response.setFaceQualityAcceptable(result.faceQuality().isAcceptable());
            response.setFaceQualityIssues(result.faceQuality().issues());
        }

        // Gaze detection
        response.setGazeLookingDown(result.gazeLookingDown());
        response.setGazeLookingAway(result.gazeLookingAway());

        // Ses analizi
        response.setAudioAnomaly(result.audioAnomaly());
        response.setAudioAnomalyType(result.audioAnomalyType());

        if (!anomalies.isEmpty()) {
            log.info("Snapshot anomalies user={} session={} → {}",
                    user.getId(), session.getId(), anomalies);
        }

        return response;
    }

    /**
     * Anomaly tipleri belirlenir, her biri için proctoring_events satırı yazılır,
     * session risk_score güncellenir.
     */
    private List<String> detectAndPersistAnomalies(
            ProctoringSession session,
            Long studentId,
            FaceServiceClient.AnalyzeResult result
    ) {
        List<String> anomalies = new ArrayList<>();

        // ─── Face anomaly (mutually exclusive) ───
        if (result.faceCount() == 0) {
            anomalies.add(ProctoringEventType.FACE_MISSING);
        } else if (result.faceCount() > 1) {
            anomalies.add(ProctoringEventType.MULTI_FACE);
        } else if (!result.identityMatch()) {
            anomalies.add(ProctoringEventType.IDENTITY_MISMATCH);
        }

        // ─── Nesne anomaly'leri (face'ten ve birbirinden bağımsız) ───
        if (result.phoneDetected()) {
            anomalies.add(ProctoringEventType.PHONE_DETECTED);
        }
        if (result.tabletDetected()) {
            anomalies.add(ProctoringEventType.TABLET_DETECTED);
        }
        if (result.headphonesDetected()) {
            anomalies.add(ProctoringEventType.HEADPHONES_DETECTED);
        }
        if (result.laptopDetected()) {
            anomalies.add("LAPTOP_DETECTED");
        }

        // ─── Gaze anomaly'leri (cooldown ile — her 30sn'de en fazla 1) ───
        if (result.gazeLookingDown()) {
            if (!hasRecentEvent(session.getId(), "GAZE_DOWN_SUSPICIOUS", GAZE_COOLDOWN_SECONDS)) {
                anomalies.add("GAZE_DOWN_SUSPICIOUS");
            }
        }
        if (result.gazeLookingAway()) {
            if (!hasRecentEvent(session.getId(), "GAZE_AWAY_SUSPICIOUS", GAZE_COOLDOWN_SECONDS)) {
                anomalies.add("GAZE_AWAY_SUSPICIOUS");
            }
        }

        // ─── Ses anomaly'leri (cooldown ile) ───
        if (result.audioAnomaly()) {
            String audioType = result.audioAnomalyType();
            String eventType = mapAudioEventType(audioType);
            if (eventType != null && !hasRecentEvent(session.getId(), eventType, AUDIO_COOLDOWN_SECONDS)) {
                anomalies.add(eventType);
            }
        }

        if (anomalies.isEmpty()) {
            return anomalies;
        }

        int totalSeverity = 0;
        for (String type : anomalies) {
            int severity = resolveSeverity(type);
            totalSeverity += severity;

            String metadata = buildMetadata(result, type);
            double confidenceScore = resolveConfidenceScore(type, result);

            ProctoringEvent event = new ProctoringEvent();
            event.setSessionId(session.getId());
            event.setExamId(session.getExamId());
            event.setStudentId(studentId);
            event.setEventType(type);
            event.setEventTime(LocalDateTime.now());
            event.setSeverity(severity);
            event.setRiskDelta(severity);
            event.setCreatedAt(LocalDateTime.now());
            event.setMetadata(metadata);
            event.setConfidenceScore(confidenceScore);
            eventRepository.save(event);
        }

        int current = session.getRiskScore() == null ? 0 : session.getRiskScore();
        session.setRiskScore(current + totalSeverity);
        sessionRepository.save(session);

        return anomalies;
    }

    /**
     * Son N saniye içinde aynı tipte event var mı? (cooldown mekanizması)
     * Gaze ve ses event'leri her 10sn snapshot'ta tetiklenebilir — cooldown olmadan
     * 3 dakikada 18 GAZE_DOWN event'i yazılır, gereksiz gürültü olur.
     */
    private boolean hasRecentEvent(Long sessionId, String eventType, int cooldownSeconds) {
        LocalDateTime cutoff = LocalDateTime.now().minusSeconds(cooldownSeconds);
        List<ProctoringEvent> recent = eventRepository
                .findBySessionIdAndEventTypeAndEventTimeAfter(sessionId, eventType, cutoff);
        return recent != null && !recent.isEmpty();
    }

    /**
     * Python ses anomaly tipini → Java event tipine map'le.
     */
    private String mapAudioEventType(String audioType) {
        if (audioType == null) return null;
        switch (audioType) {
            case "spike": return ProctoringEventType.AUDIO_SPIKE;
            case "sustained_noise": return "AUDIO_SUSTAINED_NOISE";
            case "mic_off": return "AUDIO_MIC_OFF";
            default: return null;
        }
    }

    /**
     * Event tipi başına severity değeri.
     * ProctoringEventType.ALLOWED'da tanımlı olanlar ProctoringSeverity'den gelir,
     * yeni tipler burada ek olarak handle edilir.
     */
    private int resolveSeverity(String type) {
        switch (type) {
            case "LAPTOP_DETECTED":        return 40;
            case "GAZE_DOWN_SUSPICIOUS":   return 15;
            case "GAZE_AWAY_SUSPICIOUS":   return 10;
            case "AUDIO_SUSTAINED_NOISE":  return 20;
            case "AUDIO_MIC_OFF":          return 15;
            default:
                try {
                    return ProctoringSeverity.forEvent(type);
                } catch (Exception e) {
                    return 10;
                }
        }
    }

    /**
     * Event tipi başına anlamlı confidence değeri seç.
     */
    private double resolveConfidenceScore(String type, FaceServiceClient.AnalyzeResult r) {
        if (type == null) return r.identityScore();
        switch (type) {
            case "PHONE_DETECTED":      return r.phoneConfidence();
            case "TABLET_DETECTED":     return r.tabletConfidence();
            case "HEADPHONES_DETECTED": return r.headphonesConfidence();
            case "LAPTOP_DETECTED":     return r.laptopConfidence();
            case "GAZE_DOWN_SUSPICIOUS":  return 1.0;
            case "GAZE_AWAY_SUSPICIOUS":  return 1.0;
            default:                    return r.identityScore();
        }
    }

    /**
     * Event metadata JSON — tüm snapshot bağlamını içerir.
     */
    private String buildMetadata(FaceServiceClient.AnalyzeResult result, String eventType) {
        return String.format(
                "{\"faceCount\":%d,\"identityScore\":%.4f,\"threshold\":%.2f,"
                        + "\"phoneDetected\":%s,\"phoneConfidence\":%.4f,"
                        + "\"tabletDetected\":%s,\"tabletConfidence\":%.4f,"
                        + "\"laptopDetected\":%s,\"laptopConfidence\":%.4f,"
                        + "\"headphonesDetected\":%s,\"headphonesConfidence\":%.4f,"
                        + "\"gazeLookingDown\":%s,\"gazeLookingAway\":%s,"
                        + "\"audioAnomaly\":%s,\"audioAnomalyType\":\"%s\","
                        + "\"eventType\":\"%s\",\"source\":\"snapshot\"}",
                result.faceCount(),
                result.identityScore(),
                result.threshold(),
                result.phoneDetected(),
                result.phoneConfidence(),
                result.tabletDetected(),
                result.tabletConfidence(),
                result.laptopDetected(),
                result.laptopConfidence(),
                result.headphonesDetected(),
                result.headphonesConfidence(),
                result.gazeLookingDown(),
                result.gazeLookingAway(),
                result.audioAnomaly(),
                result.audioAnomalyType() != null ? result.audioAnomalyType() : "",
                eventType
        );
    }

    /**
     * "data:image/jpeg;base64,xxxx" → "xxxx"
     */
    private String stripDataUrlPrefix(String b64) {
        if (b64 == null) return null;
        int comma = b64.indexOf(',');
        if (b64.startsWith("data:") && comma > 0) {
            return b64.substring(comma + 1);
        }
        return b64;
    }

    private User currentUser() {
        String username = SecurityUtil.getCurrentUsername();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("Kullanıcı bulunamadı: " + username));
    }
}