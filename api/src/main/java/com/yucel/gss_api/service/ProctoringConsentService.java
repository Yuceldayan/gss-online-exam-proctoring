package com.yucel.gss_api.service;

import com.yucel.gss_api.dto.ConsentRequest;
import com.yucel.gss_api.dto.ConsentResponse;
import com.yucel.gss_api.entity.ProctoringConsent;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.ExamRepository;
import com.yucel.gss_api.repository.ProctoringConsentRepository;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.security.SecurityUtil;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * KVKK rıza kayıt servisi.
 *
 * Bir öğrenci ExamLobby'de "Kabul Ediyorum"a basınca:
 *  - ProctoringConsent kaydı atılır (upsert: aynı user+exam için varsa güncellenir)
 *  - IP ve User-Agent kayda işlenir (gerektiğinde mahkemede delil olarak kullanılabilir)
 *
 * Mevcut entity'deki @PrePersist acceptedAt'ı set ediyor — yine de servis tarafında
 * da güvence altına alıyoruz.
 */
@Service
public class ProctoringConsentService {

    private final ProctoringConsentRepository consentRepository;
    private final UserRepository userRepository;
    private final ExamRepository examRepository;

    public ProctoringConsentService(
            ProctoringConsentRepository consentRepository,
            UserRepository userRepository,
            ExamRepository examRepository
    ) {
        this.consentRepository = consentRepository;
        this.userRepository = userRepository;
        this.examRepository = examRepository;
    }

    @Transactional
    public ConsentResponse recordConsent(ConsentRequest req, HttpServletRequest httpReq) {
        User user = currentUser();

        // Sınavın var olduğunu doğrula
        if (!examRepository.existsById(req.getExamId())) {
            throw new NotFoundException("Sınav bulunamadı.");
        }

        // Upsert: aynı user+exam varsa güncelle, yoksa yeni
        ProctoringConsent consent = consentRepository
                .findByUserIdAndExamId(user.getId(), req.getExamId())
                .orElseGet(ProctoringConsent::new);

        consent.setUserId(user.getId());
        consent.setExamId(req.getExamId());
        consent.setConsentTextVersion(req.getConsentTextVersion());
        consent.setAcceptedAt(LocalDateTime.now());
        consent.setIpAddress(extractClientIp(httpReq));
        consent.setUserAgent(httpReq.getHeader("User-Agent"));

        ProctoringConsent saved = consentRepository.save(consent);

        return new ConsentResponse(
                saved.getId(),
                saved.getExamId(),
                saved.getConsentTextVersion(),
                saved.getAcceptedAt()
        );
    }

    /**
     * Bir öğrenci-sınav çifti için rıza var mı?
     * ExamAssignmentService.startExam bunu zorunlu hale getirir.
     */
    @Transactional(readOnly = true)
    public boolean hasConsent(Long userId, Long examId) {
        return consentRepository.existsByUserIdAndExamId(userId, examId);
    }

    // -------- helpers --------
    private User currentUser() {
        String username = SecurityUtil.getCurrentUsername();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("Kullanıcı bulunamadı."));
    }

    /**
     * Reverse proxy / load balancer arkasında X-Forwarded-For header'ı kontrol eder.
     * Dev ortamında doğrudan remote address döner.
     */
    private String extractClientIp(HttpServletRequest req) {
        String xff = req.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            // İlk IP gerçek client (chain: client, proxy1, proxy2)
            return xff.split(",")[0].trim();
        }
        return req.getRemoteAddr();
    }
}
