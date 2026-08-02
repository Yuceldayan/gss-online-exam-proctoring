package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.AdminFaceEnrollmentListItem;
import com.yucel.gss_api.dto.ModerationActionRequest;
import com.yucel.gss_api.entity.FaceEnrollment;
import com.yucel.gss_api.entity.FaceEnrollmentStatus;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.exception.BadRequestException;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.FaceEnrollmentRepository;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.security.SecurityUtil;
import com.yucel.gss_api.service.FaceEnrollmentService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Optional;

/**
 * Admin'in öğrenci yüz kayıtlarını onaylama / reddetme endpoint'leri.
 *
 * Akış (Hafta 3 - Adım 3, 3. katman):
 *  - Öğrenci enroll yapar → backend kayıt PENDING'e düşer
 *  - Admin pending listeyi görür
 *  - 2 foto (kimlik kartı + selfie) yan yana incelenir
 *  - Cross-match skoru rozet olarak gösterilir (otomatik karar vermez, sadece dikkat çeker)
 *  - APPROVE: öğrenci sınavlara girebilir
 *  - REJECT: note ile sebep girilir, öğrenci profil sayfasında görür
 *
 * Path-based + method-level çift koruma.
 */
@RestController
@RequestMapping("/api/admin/face-enrollments")
@PreAuthorize("hasRole('ADMIN')")
public class AdminFaceEnrollmentController {

    private static final Logger log = LoggerFactory.getLogger(AdminFaceEnrollmentController.class);

    private final FaceEnrollmentRepository faceEnrollmentRepository;
    private final UserRepository userRepository;
    private final FaceEnrollmentService faceEnrollmentService;

    public AdminFaceEnrollmentController(
            FaceEnrollmentRepository faceEnrollmentRepository,
            UserRepository userRepository,
            FaceEnrollmentService faceEnrollmentService
    ) {
        this.faceEnrollmentRepository = faceEnrollmentRepository;
        this.userRepository = userRepository;
        this.faceEnrollmentService = faceEnrollmentService;
    }

    /**
     * Tüm enrollment'lar veya status'a göre filtrelenmiş.
     * GET /api/admin/face-enrollments?status=PENDING
     */
    @GetMapping
    public ResponseEntity<List<AdminFaceEnrollmentListItem>> list(
            @RequestParam(name = "status", required = false) String statusParam
    ) {
        List<FaceEnrollment> enrollments;
        if (statusParam != null && !statusParam.isBlank()) {
            FaceEnrollmentStatus status;
            try {
                status = FaceEnrollmentStatus.valueOf(statusParam.toUpperCase());
            } catch (IllegalArgumentException e) {
                throw new BadRequestException("Geçersiz status: " + statusParam +
                        " (PENDING/APPROVED/REJECTED olmalı).");
            }
            enrollments = faceEnrollmentRepository.findAllByStatusOrderByEnrolledAtDesc(status);
        } else {
            enrollments = faceEnrollmentRepository.findAllByOrderByEnrolledAtDesc();
        }

        List<AdminFaceEnrollmentListItem> items = enrollments.stream()
                .map(this::toListItem)
                .toList();
        return ResponseEntity.ok(items);
    }

    /**
     * Foto download — admin UI bunu blob URL'e çevirip <img> ile gösterir.
     * GET /api/admin/face-enrollments/{id}/photos/{kind}
     * kind: "id_card" veya "selfie"
     *
     * Auth header (Bearer JWT) zorunlu — img tag'i bunu yollayamadığı için
     * frontend fetch + URL.createObjectURL kullanır.
     */
    @GetMapping("/{id}/photos/{kind}")
    public ResponseEntity<Resource> getPhoto(
            @PathVariable Long id,
            @PathVariable String kind
    ) {
        FaceEnrollment e = faceEnrollmentRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Yüz kaydı bulunamadı."));

        String pathStr;
        if ("id_card".equalsIgnoreCase(kind)) {
            pathStr = e.getIdCardPath();
        } else if ("selfie".equalsIgnoreCase(kind)) {
            pathStr = e.getPhotoPath();
        } else {
            throw new BadRequestException("Geçersiz foto tipi: " + kind +
                    " (id_card veya selfie olmalı).");
        }

        if (pathStr == null || pathStr.isBlank()) {
            throw new NotFoundException("Bu kayıt için " + kind + " fotosu yok.");
        }
        Path path = Paths.get(pathStr);
        if (!Files.exists(path)) {
            throw new NotFoundException("Foto dosyası diskte bulunamadı: " + pathStr);
        }

        Resource resource = new FileSystemResource(path);
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .header(HttpHeaders.CACHE_CONTROL, "no-cache, no-store, must-revalidate")
                .body(resource);
    }

    /**
     * Enrollment'ı onayla. Body opsiyonel.
     */
    @PostMapping("/{id}/approve")
    public ResponseEntity<Void> approve(@PathVariable Long id) {
        Long moderatorId = currentUserId();
        faceEnrollmentService.approve(id, moderatorId);
        return ResponseEntity.ok().build();
    }

    /**
     * Enrollment'ı reddet. Body'de note (sebep) zorunlu.
     */
    @PostMapping("/{id}/reject")
    public ResponseEntity<Void> reject(
            @PathVariable Long id,
            @Valid @RequestBody ModerationActionRequest request
    ) {
        Long moderatorId = currentUserId();
        faceEnrollmentService.reject(id, moderatorId, request.getNote());
        return ResponseEntity.ok().build();
    }

    // -------- helpers --------

    private Long currentUserId() {
        String username = SecurityUtil.getCurrentUsername();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("Kullanıcı bulunamadı."))
                .getId();
    }

    private AdminFaceEnrollmentListItem toListItem(FaceEnrollment e) {
        Optional<User> userOpt = userRepository.findById(e.getUserId());
        String username = userOpt.map(User::getUsername).orElse("(silinmiş kullanıcı)");

        AdminFaceEnrollmentListItem item = new AdminFaceEnrollmentListItem();
        item.setId(e.getId());
        item.setUserId(e.getUserId());
        item.setUsername(username);
        item.setStatus(e.getStatus() != null ? e.getStatus().name() : null);
        item.setEnrolledAt(e.getEnrolledAt());
        item.setCrossMatchScore(e.getCrossMatchScore());
        item.setHasIdCard(e.getIdCardPath() != null && !e.getIdCardPath().isBlank());
        item.setHasSelfie(e.getPhotoPath() != null && !e.getPhotoPath().isBlank());
        item.setModeratedByUserId(e.getModeratedByUserId());
        item.setModeratedAt(e.getModeratedAt());
        item.setModerationNote(e.getModerationNote());
        return item;
    }
}
