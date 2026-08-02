package com.yucel.gss_api.service;

import com.yucel.gss_api.client.FaceServiceClient;
import com.yucel.gss_api.dto.FaceEnrollmentRequest;
import com.yucel.gss_api.dto.FaceEnrollmentResponse;
import com.yucel.gss_api.dto.FaceEnrollmentStatusResponse;
import com.yucel.gss_api.entity.FaceEnrollment;
import com.yucel.gss_api.entity.FaceEnrollmentStatus;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.exception.BadRequestException;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.FaceEnrollmentRepository;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.security.SecurityUtil;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.UUID;

/**
 * Öğrencinin yüz tanıma için REFERANS (enrollment) fotoğraflarını kaydeder.
 *
 * Hafta 3 (Adım 3) güncellemesi — 4 katmanlı identity binding:
 *   Katman 1 (Live capture): frontend file input kapalı, sadece getUserMedia
 *   Katman 2 (Cross-match): bu servis Python'a kimlik+selfie yollar, skoru kaydeder
 *   Katman 3 (Admin onay): kayıt PENDING durumunda, admin APPROVE veya REJECT eder
 *   Katman 4 (Sınav gating): FaceVerificationService.verifyIdentity status'u kontrol eder
 *
 * Verification (sınav öncesi kimlik doğrulama) ayrı bir servis: FaceVerificationService.
 *
 * Admin moderation metodları (approve / reject) bu sınıfta tutuluyor;
 * controller AdminFaceEnrollmentController bu metodları çağırır.
 */
@Service
public class FaceEnrollmentService {

    private static final Logger log = LoggerFactory.getLogger(FaceEnrollmentService.class);

    private final UserRepository userRepository;
    private final FaceEnrollmentRepository faceEnrollmentRepository;
    private final FaceServiceClient faceServiceClient;

    @Value("${app.proctoring.enrollment-storage:uploads/proctoring/enrollments}")
    private String enrollmentStorageDir;

    public FaceEnrollmentService(
            UserRepository userRepository,
            FaceEnrollmentRepository faceEnrollmentRepository,
            FaceServiceClient faceServiceClient
    ) {
        this.userRepository = userRepository;
        this.faceEnrollmentRepository = faceEnrollmentRepository;
        this.faceServiceClient = faceServiceClient;
    }

    // ============ STUDENT AKIŞI ============

    /**
     * Öğrenci kimlik kartı + selfie yükler. Sonuç: PENDING kayıt + cross-match skoru.
     * Mevcut kayıt varsa (REJECTED'dan yeniden başvuru) üzerine yazılır.
     */
    @Transactional
    public FaceEnrollmentResponse enroll(FaceEnrollmentRequest req) {
        User user = currentUser();

        byte[] idCardBytes = decodeBase64Image(req.getIdCardImageBase64(), "Kimlik kartı");
        byte[] selfieBytes = decodeBase64Image(req.getSelfieImageBase64(), "Selfie");

        validateImageSize(idCardBytes, "Kimlik kartı");
        validateImageSize(selfieBytes, "Selfie");

        // 1) Her iki fotoyu diske kaydet (kind ile ayrı dosya isimleri)
        String idCardPath;
        String selfiePath;
        try {
            idCardPath = saveImage(user.getId(), "idcard", idCardBytes);
            selfiePath = saveImage(user.getId(), "selfie", selfieBytes);
        } catch (Exception e) {
            log.error("Enrollment image save failed for user {}", user.getId(), e);
            throw new BadRequestException("Fotolar kaydedilemedi: " + e.getMessage());
        }

        // 2) Python servisinden cross-match skoru al (kimlik vs selfie)
        //    Skor başarısız olursa kayıt yine PENDING'e düşer — admin manuel inceler.
        Double crossMatchScore = null;
        try {
            FaceServiceClient.VerifyResult result = faceServiceClient.verify(
                    req.getIdCardImageBase64(),
                    req.getSelfieImageBase64()
            );
            crossMatchScore = result.score();
            log.info("Enrollment cross-match for user {} -> score={}", user.getId(), crossMatchScore);
        } catch (FaceServiceClient.FaceServiceClientException e) {
            // 4xx — kimlik veya selfie'de yüz bulunamadı / çoklu yüz vs.
            // Karar: kayıt yine de PENDING'e düşsün, admin gözlüyor (kullanıcının kararı).
            log.warn("Enrollment cross-match failed (4xx): status={} detail={}",
                    e.getStatusCode(), e.getMessage());
        } catch (FaceServiceClient.FaceServiceUnavailableException e) {
            // Python servisi down — yine PENDING'e kaydet, admin manuel inceleyecek.
            log.error("Face service unavailable during enrollment: {}", e.getMessage());
        }

        // 3) DB upsert — yeni kayıt veya mevcut kullanıcı için tüm moderation alanlarını reset
        FaceEnrollment enrollment = faceEnrollmentRepository
                .findByUserId(user.getId())
                .orElseGet(FaceEnrollment::new);

        enrollment.setUserId(user.getId());
        enrollment.setIdCardPath(idCardPath);
        enrollment.setPhotoPath(selfiePath);
        enrollment.setEmbedding(null);
        enrollment.setEmbeddingVersion("pending-v0");
        enrollment.setQualityScore(null);
        enrollment.setCrossMatchScore(crossMatchScore);
        enrollment.setStatus(FaceEnrollmentStatus.PENDING);
        // Önceki onay/red durumunu temizle (yeni başvuru sıfırdan):
        enrollment.setModeratedByUserId(null);
        enrollment.setModeratedAt(null);
        enrollment.setModerationNote(null);
        enrollment.setEnrolledAt(LocalDateTime.now());

        faceEnrollmentRepository.save(enrollment);

        log.info("Face enrollment saved for user={} idCard={} selfie={} status=PENDING crossMatch={}",
                user.getId(), idCardPath, selfiePath, crossMatchScore);

        return new FaceEnrollmentResponse(
                true,
                enrollment.getEnrolledAt(),
                "Yüz kaydınız oluşturuldu ve admin onayına gönderildi. " +
                "Onaylanana kadar sınavlara giremezsiniz."
        );
    }

    @Transactional(readOnly = true)
    public FaceEnrollmentStatusResponse getMyStatus() {
        User user = currentUser();
        return faceEnrollmentRepository.findByUserId(user.getId())
                .map(e -> new FaceEnrollmentStatusResponse(
                        true,
                        e.getStatus() != null ? e.getStatus().name() : null,
                        e.getEnrolledAt(),
                        e.getEmbeddingVersion(),
                        e.getCrossMatchScore(),
                        e.getModerationNote()
                ))
                .orElse(new FaceEnrollmentStatusResponse(false, null, null, null, null, null));
    }

    // ============ ADMIN AKIŞI ============

    /**
     * Admin onayı. status → APPROVED, moderation alanları doldurulur.
     */
    @Transactional
    public void approve(Long enrollmentId, Long moderatorUserId) {
        FaceEnrollment e = faceEnrollmentRepository.findById(enrollmentId)
                .orElseThrow(() -> new NotFoundException("Yüz kaydı bulunamadı."));
        e.setStatus(FaceEnrollmentStatus.APPROVED);
        e.setModeratedByUserId(moderatorUserId);
        e.setModeratedAt(LocalDateTime.now());
        e.setModerationNote(null);
        faceEnrollmentRepository.save(e);
        log.info("Face enrollment {} APPROVED by user {}", enrollmentId, moderatorUserId);
    }

    /**
     * Admin reddi. status → REJECTED, note ile sebep kaydedilir (öğrenci görür).
     */
    @Transactional
    public void reject(Long enrollmentId, Long moderatorUserId, String note) {
        if (note == null || note.isBlank()) {
            throw new BadRequestException("Red sebebi (note) zorunlu.");
        }
        FaceEnrollment e = faceEnrollmentRepository.findById(enrollmentId)
                .orElseThrow(() -> new NotFoundException("Yüz kaydı bulunamadı."));
        e.setStatus(FaceEnrollmentStatus.REJECTED);
        e.setModeratedByUserId(moderatorUserId);
        e.setModeratedAt(LocalDateTime.now());
        e.setModerationNote(note.trim());
        faceEnrollmentRepository.save(e);
        log.info("Face enrollment {} REJECTED by user {} note={}", enrollmentId, moderatorUserId, note);
    }

    // ============ HELPERS ============

    private User currentUser() {
        String username = SecurityUtil.getCurrentUsername();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("Kullanıcı bulunamadı."));
    }

    private byte[] decodeBase64Image(String b64, String label) {
        if (b64 == null || b64.isBlank()) {
            throw new BadRequestException(label + " base64 boş.");
        }
        String cleaned = b64.contains(",") ? b64.substring(b64.indexOf(",") + 1) : b64;
        try {
            return Base64.getDecoder().decode(cleaned);
        } catch (IllegalArgumentException e) {
            throw new BadRequestException(label + " için geçersiz base64.");
        }
    }

    private void validateImageSize(byte[] bytes, String label) {
        if (bytes.length < 2000) {
            throw new BadRequestException(label + " fotosu çok küçük veya bozuk (min 2KB).");
        }
        if (bytes.length > 5 * 1024 * 1024) {
            throw new BadRequestException(label + " fotosu çok büyük (max 5MB).");
        }
    }

    /**
     * uploads/proctoring/enrollments/user_{id}_{kind}_{uuid}.jpg
     * Eski dosyalar audit için silinmiyor.
     */
    private String saveImage(Long userId, String kind, byte[] bytes) throws Exception {
        Path dir = Paths.get(enrollmentStorageDir);
        Files.createDirectories(dir);

        String filename = String.format("user_%d_%s_%s.jpg", userId, kind, UUID.randomUUID());
        Path target = dir.resolve(filename);
        Files.write(target, bytes);

        return target.toString().replace("\\", "/");
    }
}
