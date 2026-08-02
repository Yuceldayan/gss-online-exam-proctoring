package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.ForgotPasswordRequest;
import com.yucel.gss_api.dto.LoginRequest;
import com.yucel.gss_api.dto.RegisterRequest;
import com.yucel.gss_api.service.AuthService;
import com.yucel.gss_api.service.PasswordResetService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Public auth endpoints.
 *
 * NOT: @CrossOrigin kaldırıldı — CORS, SecurityConfig'deki tek
 * CorsConfigurationSource'tan yönetiliyor.
 *
 * Endpoint'ler:
 *  - POST /api/auth/register         → her zaman STUDENT açar
 *  - POST /api/auth/login            → JWT döner
 *  - POST /api/auth/forgot-password  → ✅ YENİ: şifre sıfırlama talebi
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final PasswordResetService passwordResetService;

    public AuthController(AuthService authService,
                          PasswordResetService passwordResetService) {
        this.authService = authService;
        this.passwordResetService = passwordResetService;
    }

    /**
     * Public register — sadece STUDENT açabilir.
     * studentNumber zorunlu, fullName opsiyonel, role IGNORE.
     */
    @PostMapping("/register")
    public ResponseEntity<Map<String, String>> register(@Valid @RequestBody RegisterRequest request) {
        authService.register(request);
        return ResponseEntity.ok(Map.of("status", "REGISTER_OK"));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, String>> login(@Valid @RequestBody LoginRequest request) {
        String token = authService.login(request);
        return ResponseEntity.ok(Map.of("token", token));
    }

    /**
     * ✅ YENİ - Hafta 7
     * Şifre sıfırlama talebi oluşturur. Public endpoint.
     *
     * Akış:
     *  - identifier: username VEYA studentNumber
     *  - Backend talep oluşturur (PENDING), admin onayına düşer
     *  - Admin onaylarsa şifre 123456'ya reset edilir
     *
     * Güvenlik notu:
     *  Kullanıcı bulunamasa bile aynı response döner (username enumeration koruması).
     *  Frontend'de her zaman "Talebiniz alındı" mesajı gösterilebilir.
     */
    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request) {

        passwordResetService.createRequest(request.identifier);

        return ResponseEntity.ok(Map.of(
                "status", "REQUEST_RECEIVED",
                "message", "Talebiniz alındı. Admin onayından sonra şifreniz 123456'ya sıfırlanacaktır."
        ));
    }
}