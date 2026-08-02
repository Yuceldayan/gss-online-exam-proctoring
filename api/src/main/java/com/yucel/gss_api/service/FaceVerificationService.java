package com.yucel.gss_api.service;

import com.yucel.gss_api.client.FaceServiceClient;
import com.yucel.gss_api.dto.IdentityCheckRequest;
import com.yucel.gss_api.dto.IdentityCheckResponse;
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
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

/**
 * Sınav öncesi yüz DOĞRULAMA servisi.
 *
 * Hafta 3 - Adım 2: STUB kaldırıldı, gerçek Python servisi.
 * Hafta 3 - Adım 3 ek: APPROVED olmayan enrollment'lar sınava giremez (4. katman).
 *
 * Reason kodları:
 *  - NOT_ENROLLED      : hiç kayıt yok
 *  - PENDING_APPROVAL  : kayıt var ama admin onayı bekliyor
 *  - ENROLLMENT_REJECTED : admin reddetmiş
 *  - INVALID_IMAGE     : selfie bozuk
 *  - REFERENCE_MISSING : referans foto dosyada yok
 *  - NO_FACE_OR_MULTIPLE : Python yüz bulamadı / çoklu yüz
 *  - INVALID_REQUEST   : Python başka 4xx
 *  - LOW_SIMILARITY    : score < threshold
 *  - null              : başarılı (match=true)
 */
@Service
public class FaceVerificationService {

    private static final Logger log = LoggerFactory.getLogger(FaceVerificationService.class);
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final UserRepository userRepository;
    private final FaceEnrollmentRepository faceEnrollmentRepository;
    private final FaceServiceClient faceServiceClient;

    @Value("${app.proctoring.verification-storage:uploads/proctoring/verifications}")
    private String verificationStorageDir;

    @Value("${face.service.verify-threshold:0.5}")
    private double verifyThreshold;

    public FaceVerificationService(
            UserRepository userRepository,
            FaceEnrollmentRepository faceEnrollmentRepository,
            FaceServiceClient faceServiceClient
    ) {
        this.userRepository = userRepository;
        this.faceEnrollmentRepository = faceEnrollmentRepository;
        this.faceServiceClient = faceServiceClient;
    }

    public IdentityCheckResponse verifyIdentity(IdentityCheckRequest req) {
        User user = currentUser();

        // 1) ENROLLMENT KONTROLÜ
        Optional<FaceEnrollment> enrollmentOpt = faceEnrollmentRepository.findByUserId(user.getId());
        if (enrollmentOpt.isEmpty()) {
            log.warn("Identity check: user {} has no enrollment", user.getId());
            return new IdentityCheckResponse(false, 0.0, verifyThreshold, "NOT_ENROLLED", false);
        }
        FaceEnrollment enrollment = enrollmentOpt.get();

        // 2) STATUS KONTROLÜ — sadece APPROVED sınava girebilir (Hafta 3 Adım 3, 4. katman)
        FaceEnrollmentStatus status = enrollment.getStatus();
        if (status != FaceEnrollmentStatus.APPROVED) {
            String reason = switch (status) {
                case PENDING -> "PENDING_APPROVAL";
                case REJECTED -> "ENROLLMENT_REJECTED";
                default -> "NOT_APPROVED";
            };
            log.warn("Identity check blocked: user {} enrollment status={}", user.getId(), status);
            return new IdentityCheckResponse(false, 0.0, verifyThreshold, reason, false);
        }

        // 3) Selfie decode + temel sanity
        byte[] selfieBytes = decodeBase64Image(req.getImageBase64());
        if (selfieBytes.length < 1000) {
            return new IdentityCheckResponse(
                    false, 0.0, verifyThreshold, "INVALID_IMAGE", false);
        }

        // 4) Selfie'yi audit için sakla
        String selfiePath;
        try {
            selfiePath = saveVerificationImage(user.getId(), req.getExamId(), selfieBytes);
        } catch (Exception e) {
            log.error("Verification image save failed", e);
            selfiePath = null;
        }

        // 5) Referans fotoyu diskten oku → base64
        String referenceB64;
        try {
            byte[] referenceBytes = Files.readAllBytes(Paths.get(enrollment.getPhotoPath()));
            referenceB64 = Base64.getEncoder().encodeToString(referenceBytes);
        } catch (Exception e) {
            log.error("Reference photo could not be read: {}", enrollment.getPhotoPath(), e);
            return new IdentityCheckResponse(
                    false, 0.0, verifyThreshold, "REFERENCE_MISSING", false);
        }

        String liveB64 = req.getImageBase64();

        // 6) Python servisine git
        double score;
        try {
            FaceServiceClient.VerifyResult result = faceServiceClient.verify(referenceB64, liveB64);
            score = result.score();
        } catch (FaceServiceClient.FaceServiceClientException e) {
            String reason = (e.getStatusCode() == 422) ? "NO_FACE_OR_MULTIPLE" : "INVALID_REQUEST";
            log.warn("Face service rejected: status={} detail={} reason={}",
                    e.getStatusCode(), e.getMessage(), reason);
            return new IdentityCheckResponse(false, 0.0, verifyThreshold, reason, false);
        } catch (FaceServiceClient.FaceServiceUnavailableException e) {
            // FAIL-CLOSED — sınav başlatma
            log.error("Face service unavailable: {}", e.getMessage());
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Yüz doğrulama servisi şu an kullanılamıyor, lütfen biraz sonra tekrar deneyin.");
        }

        boolean match = score >= verifyThreshold;
        log.info("Face verify: user={} exam={} score={} match={} ref={} selfie={}",
                user.getId(), req.getExamId(), score, match,
                enrollment.getPhotoPath(), selfiePath);

        return new IdentityCheckResponse(
                match,
                score,
                verifyThreshold,
                match ? null : "LOW_SIMILARITY",
                false   // STUB değil, gerçek mikroservis cevabı
        );
    }

    // -------- helpers --------

    private User currentUser() {
        String username = SecurityUtil.getCurrentUsername();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("Kullanıcı bulunamadı."));
    }

    private byte[] decodeBase64Image(String b64) {
        String cleaned = b64.contains(",") ? b64.substring(b64.indexOf(",") + 1) : b64;
        try {
            return Base64.getDecoder().decode(cleaned);
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Geçersiz base64 görsel.");
        }
    }

    private String saveVerificationImage(Long userId, Long examId, byte[] bytes) throws Exception {
        String day = LocalDateTime.now().format(DATE_FMT);
        Path dir = Paths.get(verificationStorageDir, day);
        Files.createDirectories(dir);

        String filename = String.format("exam%d_user%d_%s.jpg",
                examId, userId, UUID.randomUUID());
        Path target = dir.resolve(filename);
        Files.write(target, bytes);

        return target.toString().replace("\\", "/");
    }
}
