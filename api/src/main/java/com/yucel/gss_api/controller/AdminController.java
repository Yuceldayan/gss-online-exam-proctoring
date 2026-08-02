package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.PasswordResetListItem;
import com.yucel.gss_api.dto.PasswordResetRejectRequest;
import com.yucel.gss_api.dto.RegisterRequest;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.service.AuthService;
import com.yucel.gss_api.service.PasswordResetService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Admin endpoints.
 * SecurityConfig'de /api/admin/** -> hasRole("ADMIN") koruması mevcut;
 * ek güvenlik için method-level @PreAuthorize de eklendi.
 */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AuthService authService;
    private final PasswordResetService passwordResetService;
    private final UserRepository userRepository;

    public AdminController(AuthService authService,
                           PasswordResetService passwordResetService,
                           UserRepository userRepository) {
        this.authService = authService;
        this.passwordResetService = passwordResetService;
        this.userRepository = userRepository;
    }

    @GetMapping("/ping")
    public String ping() {
        return "ADMIN_OK";
    }

    // ============================================================
    // KULLANICI OLUŞTURMA
    // Public /api/auth/register sadece STUDENT açabildiği için, bu endpoint zorunlu.
    // ADMIN/TEACHER/STUDENT herhangi birini oluşturabilir (role parametresine göre).
    // ============================================================
    @PostMapping("/users")
    public String createUser(@Valid @RequestBody RegisterRequest request) {
        authService.adminCreateUser(request);
        return "USER_CREATED";
    }

    // ============================================================
    // ✅ YENİ - Hafta 7 — ŞİFRE SIFIRLAMA TALEPLERİ
    // ============================================================

    /**
     * Bekleyen (PENDING) şifre sıfırlama taleplerini listeler.
     * En yeni üstte.
     */
    @GetMapping("/password-resets")
    public List<PasswordResetListItem> listPendingResets() {
        return passwordResetService.listPending().stream()
                .map(PasswordResetListItem::from)
                .toList();
    }

    /**
     * Talebi onaylar:
     *  - İlgili kullanıcının şifresi 123456'ya reset edilir
     *  - Talep APPROVED'a çevrilir
     *  - processedBy = bu admin
     */
    @PostMapping("/password-resets/{id}/approve")
    public ResponseEntity<Map<String, String>> approveReset(@PathVariable Long id) {
        User admin = currentAdmin();
        passwordResetService.approve(id, admin);
        return ResponseEntity.ok(Map.of(
                "status", "APPROVED",
                "message", "Şifre 123456'ya sıfırlandı."
        ));
    }

    /**
     * Talebi reddeder. Şifre değiştirilmez.
     * Opsiyonel "note" alanıyla sebep açıklanabilir.
     */
    @PostMapping("/password-resets/{id}/reject")
    public ResponseEntity<Map<String, String>> rejectReset(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) PasswordResetRejectRequest body) {

        User admin = currentAdmin();
        String note = (body != null) ? body.note : null;
        passwordResetService.reject(id, admin, note);
        return ResponseEntity.ok(Map.of("status", "REJECTED"));
    }

    // ============================================================
    // HELPERS
    // ============================================================
    private User currentAdmin() {
        String username = (String) SecurityContextHolder.getContext()
                .getAuthentication().getPrincipal();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("Admin kullanıcı bulunamadı."));
    }
}