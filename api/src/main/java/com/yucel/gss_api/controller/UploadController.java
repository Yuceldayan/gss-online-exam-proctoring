package com.yucel.gss_api.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.*;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Görsel upload controller (öğretmen sınav soruları için).
 *
 * FAZ 3 GÜVENLİK GÜNCELLEMELERİ (Mayıs 2026):
 *   - MIME whitelist'i sıkılaştırıldı: önceden "image/*" geçiyordu ki bu
 *     "image/svg+xml" gibi XSS yüzeyi olan formatları da kabul ediyordu.
 *     Artık sadece raster formatlar (jpeg/png/webp/gif) kabul ediliyor.
 *   - Uzantı whitelist'i eklendi: content-type spoofing'e karşı ek katman.
 *   - Maksimum 5 MB sınırı (application.properties multipart limit'iyle
 *     de tutarlı; o sınıra ulaşmadan burada erken reddediliyor).
 *   - PreAuthorize TEACHER+ADMIN — SecurityConfig zaten /api/teacher/**
 *     koruması var; method-level @PreAuthorize defense in depth.
 */
@RestController
@RequestMapping("/api/teacher/uploads")
@PreAuthorize("hasAnyRole('TEACHER','ADMIN')")
public class UploadController {

    // ✅ Proje kökünde: ./uploads/questions
    private final Path root = Paths.get("uploads", "questions");

    // ✅ FAZ 3 — Sıkı MIME whitelist
    private static final Set<String> ALLOWED_MIME = Set.of(
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
    );

    // ✅ FAZ 3 — Uzantı whitelist (content-type spoofing'e karşı)
    private static final Set<String> ALLOWED_EXT = Set.of(
            ".jpg", ".jpeg", ".png", ".webp", ".gif"
    );

    // ✅ FAZ 3 — Maks dosya boyutu (bytes). application.properties'teki
    // spring.servlet.multipart.max-file-size ile uyumlu olmalı.
    private static final long MAX_FILE_SIZE_BYTES = 5L * 1024 * 1024; // 5 MB

    @PostMapping("/image")
    public ResponseEntity<?> uploadImage(@RequestParam("file") MultipartFile file) {

        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Dosya boş"));
        }

        // 1) Boyut kontrolü (multipart limit'i geçse bile defansif)
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Dosya 5 MB'tan büyük olamaz."
            ));
        }

        // 2) MIME whitelist
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_MIME.contains(contentType.toLowerCase(Locale.ROOT))) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Sadece JPEG/PNG/WEBP/GIF görselleri yüklenebilir."
            ));
        }

        // 3) Uzantı whitelist
        String original = StringUtils.cleanPath(
                file.getOriginalFilename() == null ? "file" : file.getOriginalFilename()
        );
        String ext = "";
        int dot = original.lastIndexOf('.');
        if (dot >= 0) {
            ext = original.substring(dot).toLowerCase(Locale.ROOT);
        }
        if (!ALLOWED_EXT.contains(ext)) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Geçersiz uzantı. İzin verilen: .jpg .jpeg .png .webp .gif"
            ));
        }

        try {
            Files.createDirectories(root);

            // ✅ UUID ile güvenli dosya adı — orijinal isimden hiçbir karakter taşımıyoruz
            String safeName = UUID.randomUUID() + ext;
            Path target = root.resolve(safeName);

            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);

            // ✅ Frontend bunu kullanacak (WebConfig /uploads/** mapping ile serve eder)
            String imageUrl = "/uploads/questions/" + safeName;

            return ResponseEntity.ok(Map.of("imageUrl", imageUrl));

        } catch (Exception e) {
            return ResponseEntity.internalServerError()
                    .body(Map.of("message", "Upload hatası: " + e.getMessage()));
        }
    }
}