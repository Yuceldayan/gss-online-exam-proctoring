package com.yucel.gss_api.service;

import com.yucel.gss_api.entity.PasswordResetRequest;
import com.yucel.gss_api.entity.PasswordResetStatus;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.exception.BadRequestException;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.PasswordResetRequestRepository;
import com.yucel.gss_api.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * Şifre sıfırlama talep akışı.
 *
 * AKIŞ:
 *  1) Kullanıcı /api/auth/forgot-password endpoint'ine username/studentNumber yollar
 *     → createRequest() çağrılır, PENDING bir kayıt oluşur
 *  2) Admin /api/admin/password-resets ile bekleyenleri listeler → listPending()
 *  3) Admin onaylar → approve(): şifre 123456'ya reset, status=APPROVED
 *     Admin reddeder → reject(): status=REJECTED, note opsiyonel
 *  4) Kullanıcı yeniden 123456 ile login → kendi şifresini değiştirebilir
 *
 * SUNUM VURGULARI (jüri sorabilir):
 *  - Username enumeration koruması
 *  - Duplicate PENDING önleme
 *  - Admin moderation (KVKK)
 */
@Service
public class PasswordResetService {

    private static final String RESET_PASSWORD = "123456";

    private final UserRepository userRepository;
    private final PasswordResetRequestRepository prrRepository;
    private final PasswordEncoder passwordEncoder;

    public PasswordResetService(UserRepository userRepository,
                                PasswordResetRequestRepository prrRepository,
                                PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.prrRepository = prrRepository;
        this.passwordEncoder = passwordEncoder;
    }

    // ============================================================
    // 1) Talep oluştur (kullanıcı tarafı, public)
    // ============================================================
    @Transactional
    public void createRequest(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            throw new BadRequestException("Kullanıcı adı veya öğrenci numarası zorunludur.");
        }

        String key = identifier.trim();

        Optional<User> userOpt = userRepository.findByUsername(key);
        if (userOpt.isEmpty()) {
            userOpt = userRepository.findByStudentNumber(key);
        }

        // Username enumeration koruması
        if (userOpt.isEmpty()) {
            return;
        }

        User user = userOpt.get();

        // Duplicate önleme
        Optional<PasswordResetRequest> existing = prrRepository
                .findFirstByUserAndStatusOrderByRequestedAtDesc(user, PasswordResetStatus.PENDING);

        if (existing.isPresent()) {
            return;
        }

        PasswordResetRequest request = new PasswordResetRequest();
        request.setUser(user);
        request.setStatus(PasswordResetStatus.PENDING);
        request.setRequestedAt(Instant.now());

        prrRepository.save(request);
    }

    // ============================================================
    // 2) Bekleyen talepleri listele (admin tarafı)
    //
    // ✅ HAFTA 8 FIX: @Transactional(readOnly=true) eklendi.
    // Repository tarafında zaten JOIN FETCH var ama defansif olarak
    // transaction sınırı çizmek de iyi pratik:
    //  - readOnly=true → JPA dirty checking yapmaz (küçük performans bonus)
    //  - Hibernate session açık kalır (proxy lazy load çalışır, yine de
    //    artık JOIN FETCH'ten dolayı tetiklenmiyor)
    // ============================================================
    @Transactional(readOnly = true)
    public List<PasswordResetRequest> listPending() {
        return prrRepository.findByStatusOrderByRequestedAtDesc(PasswordResetStatus.PENDING);
    }

    // ============================================================
    // 3) Onayla (admin tarafı)
    // ============================================================
    @Transactional
    public void approve(Long requestId, User admin) {
        PasswordResetRequest request = prrRepository.findById(requestId)
                .orElseThrow(() -> new NotFoundException("Talep bulunamadı."));

        if (request.getStatus() != PasswordResetStatus.PENDING) {
            throw new BadRequestException("Talep zaten işlenmiş.");
        }

        User user = request.getUser();
        user.setPassword(passwordEncoder.encode(RESET_PASSWORD));
        userRepository.save(user);

        request.setStatus(PasswordResetStatus.APPROVED);
        request.setProcessedBy(admin);
        request.setProcessedAt(Instant.now());
        prrRepository.save(request);
    }

    // ============================================================
    // 4) Reddet (admin tarafı)
    // ============================================================
    @Transactional
    public void reject(Long requestId, User admin, String note) {
        PasswordResetRequest request = prrRepository.findById(requestId)
                .orElseThrow(() -> new NotFoundException("Talep bulunamadı."));

        if (request.getStatus() != PasswordResetStatus.PENDING) {
            throw new BadRequestException("Talep zaten işlenmiş.");
        }

        request.setStatus(PasswordResetStatus.REJECTED);
        request.setProcessedBy(admin);
        request.setProcessedAt(Instant.now());
        request.setNote(note != null && !note.isBlank() ? note.trim() : null);
        prrRepository.save(request);
    }
}