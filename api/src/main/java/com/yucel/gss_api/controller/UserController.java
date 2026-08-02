package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.ChangePasswordRequest;
import com.yucel.gss_api.dto.UserStatsResponse;
import com.yucel.gss_api.exception.BadRequestException;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.service.UserStatsService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserStatsService userStatsService;

    public UserController(UserRepository userRepository,
                          PasswordEncoder passwordEncoder,
                          UserStatsService userStatsService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.userStatsService = userStatsService;
    }

    @GetMapping("/me")
    public Map<String, Object> me() {
        String username = (String) SecurityContextHolder.getContext()
                .getAuthentication().getPrincipal();

        var user = userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("User not found"));

        Map<String, Object> res = new HashMap<>();
        res.put("id", user.getId());
        res.put("username", user.getUsername());
        res.put("role", user.getRole().name());
        // ✅ YENİ - profil/admin paneli için ek alanlar
        res.put("studentNumber", user.getStudentNumber());
        res.put("fullName", user.getFullName());
        return res;
    }

    /**
     * ✅ YENİ - Hafta 8
     * Profil sayfasında gösterilen rol-bazlı istatistikler.
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/me/stats")
    public UserStatsResponse myStats() {
        String username = (String) SecurityContextHolder.getContext()
                .getAuthentication().getPrincipal();

        var user = userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("User not found"));

        return userStatsService.forUser(user);
    }

    /**
     * Kullanıcı kendi şifresini değiştirir.
     */
    @PreAuthorize("isAuthenticated()")
    @PostMapping("/me/password")
    public ResponseEntity<Map<String, String>> changePassword(
            @Valid @RequestBody ChangePasswordRequest req
    ) {
        String username = (String) SecurityContextHolder.getContext()
                .getAuthentication().getPrincipal();

        var user = userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("User not found"));

        if (!passwordEncoder.matches(req.getCurrentPassword(), user.getPassword())) {
            throw new BadRequestException("Mevcut şifreniz yanlış.");
        }

        if (passwordEncoder.matches(req.getNewPassword(), user.getPassword())) {
            throw new BadRequestException("Yeni şifre eskisinin aynısı olamaz.");
        }

        user.setPassword(passwordEncoder.encode(req.getNewPassword()));
        userRepository.save(user);

        return ResponseEntity.ok(Map.of("status", "PASSWORD_CHANGED"));
    }
}