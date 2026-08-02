package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.FaceEnrollmentRequest;
import com.yucel.gss_api.dto.FaceEnrollmentResponse;
import com.yucel.gss_api.dto.FaceEnrollmentStatusResponse;
import com.yucel.gss_api.service.FaceEnrollmentService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Öğrencinin kendi yüz tanıma kaydını yönettiği endpoint'ler.
 *
 * Hafta 3 güncellemesi: enroll artık 2 foto alır (kimlik kartı + selfie).
 * Backend Python servisinde cross-match yapar, kayıt PENDING durumunda
 * admin onayına gönderilir.
 *
 * - GET  /api/me/face-enrollment   → status (enrolled? hangi durumda? not?)
 * - POST /api/me/face-enrollment   → kayıt (kimlik kartı + selfie)
 *
 * Admin moderation ayrı controller'da: AdminFaceEnrollmentController.
 */
@RestController
@RequestMapping("/api/me/face-enrollment")
public class FaceEnrollmentController {

    private final FaceEnrollmentService faceEnrollmentService;

    public FaceEnrollmentController(FaceEnrollmentService faceEnrollmentService) {
        this.faceEnrollmentService = faceEnrollmentService;
    }

    @PreAuthorize("hasRole('STUDENT')")
    @GetMapping
    public ResponseEntity<FaceEnrollmentStatusResponse> getMyStatus() {
        return ResponseEntity.ok(faceEnrollmentService.getMyStatus());
    }

    @PreAuthorize("hasRole('STUDENT')")
    @PostMapping
    public ResponseEntity<FaceEnrollmentResponse> enroll(
            @Valid @RequestBody FaceEnrollmentRequest request
    ) {
        return ResponseEntity.ok(faceEnrollmentService.enroll(request));
    }
}
