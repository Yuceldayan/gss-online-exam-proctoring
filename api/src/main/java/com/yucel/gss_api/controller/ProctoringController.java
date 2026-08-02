package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.ConsentRequest;
import com.yucel.gss_api.dto.ConsentResponse;
import com.yucel.gss_api.dto.ExamRiskOverviewResponse;
import com.yucel.gss_api.dto.IdentityCheckRequest;
import com.yucel.gss_api.dto.IdentityCheckResponse;
import com.yucel.gss_api.dto.ProctoringEventRequest;
import com.yucel.gss_api.dto.ProctoringEventResponse;
import com.yucel.gss_api.dto.ProctoringSessionStartResponse;
import com.yucel.gss_api.service.FaceVerificationService;
import com.yucel.gss_api.service.ProctoringConsentService;
import com.yucel.gss_api.service.ProctoringService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Proctoring endpoints.
 * Hafta 2: consent + identity-check.
 * Hafta 5.1: risk-overview (agregat özet).
 * Hafta 5.3: student detail (drill-down event timeline için).
 * Hafta 6.2: OpenAPI annotation'larıyla Swagger UI'da görünür hale getirildi.
 */
@Tag(
        name = "Proctoring",
        description = "Sınav gözetim oturumları, davranış/görsel/işitsel/nesne event'leri, " +
                "öğretmen risk özetleri ve öğrenci drill-down timeline'ı."
)
@RestController
@RequestMapping("/api/proctoring")
@SecurityRequirement(name = "bearerAuth")
public class ProctoringController {

    private final ProctoringService proctoringService;
    private final ProctoringConsentService consentService;
    private final FaceVerificationService faceVerificationService;

    public ProctoringController(
            ProctoringService proctoringService,
            ProctoringConsentService consentService,
            FaceVerificationService faceVerificationService
    ) {
        this.proctoringService = proctoringService;
        this.consentService = consentService;
        this.faceVerificationService = faceVerificationService;
    }

    // ============================================================
    // STUDENT — Session lifecycle
    // ============================================================

    @Operation(
            summary = "Proctoring oturumu başlat",
            description = "Sınav öncesi öğrencinin yeni bir gözetim oturumu açar. " +
                    "Dönen sessionId, sonraki event ve snapshot çağrılarında kullanılır."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Session başlatıldı"),
            @ApiResponse(responseCode = "403", description = "Öğrenci rolü gerekli"),
            @ApiResponse(responseCode = "404", description = "Sınav bulunamadı")
    })
    @PreAuthorize("hasRole('STUDENT')")
    @PostMapping("/start")
    public ResponseEntity<ProctoringSessionStartResponse> start(
            @Parameter(description = "Sınav ID'si", required = true, example = "5")
            @RequestParam Long examId
    ) {
        Long sessionId = proctoringService.startSession(examId);
        return ResponseEntity.ok(new ProctoringSessionStartResponse(sessionId));
    }

    @Operation(
            summary = "Proctoring event kaydet",
            description = "Browser guard tarafından tetiklenen event'i (PAGE_HIDDEN, FULLSCREEN_EXIT, " +
                    "COPY_ATTEMPT, AUDIO_SPIKE vb.) DB'ye yazar. event_type whitelist'te olmalı; " +
                    "severity sunucu tarafında belirlenir — client manipülasyonuna karşı."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Event kaydedildi"),
            @ApiResponse(responseCode = "403", description = "Bilinmeyen event_type veya yetki yok")
    })
    @PreAuthorize("hasRole('STUDENT')")
    @PostMapping("/event")
    public ResponseEntity<Map<String, String>> logEvent(@RequestBody ProctoringEventRequest request) {
        proctoringService.logEvent(request);
        return ResponseEntity.ok(Map.of("status", "OK"));
    }

    @Operation(
            summary = "Proctoring oturumunu bitir",
            description = "Sınav tamamlandığında session'ı kapatır (ended_at set edilir). " +
                    "Bundan sonra gelen snapshot/event istekleri 409 ile reddedilir."
    )
    @PreAuthorize("hasRole('STUDENT')")
    @PostMapping("/finish")
    public ResponseEntity<Map<String, String>> finish(
            @Parameter(description = "Bitirilecek session ID'si", required = true)
            @RequestParam Long sessionId
    ) {
        proctoringService.finishSession(sessionId);
        return ResponseEntity.ok(Map.of("status", "OK"));
    }

    // ============================================================
    // TEACHER / ADMIN — Read-only
    // ============================================================

    @Operation(
            summary = "Sınava ait tüm event'leri listele",
            description = "Bir sınavdaki tüm öğrencilerin tüm proctoring event'lerini döner. " +
                    "Ham veridir; risk paneli toplu görünüm için /risk-overview kullanır."
    )
    @PreAuthorize("hasAnyRole('TEACHER','ADMIN')")
    @GetMapping("/exam/{examId}/events")
    public ResponseEntity<List<ProctoringEventResponse>> getEventsByExam(
            @Parameter(description = "Sınav ID'si", required = true)
            @PathVariable Long examId
    ) {
        return ResponseEntity.ok(proctoringService.getEventsByExamId(examId));
    }

    @Operation(
            summary = "Risk Overview — sınav agregat özeti (Hafta 5.1)",
            description = """
                    Sınavdaki tüm öğrencilerin agregat risk özeti.
                    Her satır: risk_score + event_count + status
                    (NORMAL / SUSPICIOUS / HIGH_RISK / CHEATING_LIKELY).
                    Status sunucu tarafında hesaplanır (ProctoringService.computeStatus);
                    eşikler tek yerden — frontend mantığı tekrarlamaz.
                    """
    )
    @PreAuthorize("hasAnyRole('TEACHER','ADMIN')")
    @GetMapping("/exam/{examId}/risk-overview")
    public ResponseEntity<ExamRiskOverviewResponse> getRiskOverview(
            @Parameter(description = "Sınav ID'si", required = true)
            @PathVariable Long examId
    ) {
        return ResponseEntity.ok(proctoringService.getRiskOverview(examId));
    }

    @Operation(
            summary = "Drill-down: tek öğrencinin event timeline'ı (Hafta 5.3)",
            description = "Bir sınavdaki tek bir öğrencinin tüm event'lerini event_time DESC sırayla döner. " +
                    "Frontend Drawer'ında severity dağılımı + dikey timeline olarak gösterilir."
    )
    @PreAuthorize("hasAnyRole('TEACHER','ADMIN')")
    @GetMapping("/exam/{examId}/student/{studentId}/events")
    public ResponseEntity<List<ProctoringEventResponse>> getEventsByExamAndStudent(
            @Parameter(description = "Sınav ID'si", required = true)
            @PathVariable Long examId,
            @Parameter(description = "Öğrenci ID'si", required = true)
            @PathVariable Long studentId
    ) {
        return ResponseEntity.ok(proctoringService.getEventsByExamAndStudent(examId, studentId));
    }

    // ============================================================
    // STUDENT — Consent + Identity (Hafta 2)
    // ============================================================

    @Operation(
            summary = "KVKK gözetim onayı kaydet",
            description = "Öğrenci sınava girmeden önce webcam + mikrofon + browser guards onayını " +
                    "kaydeder. IP + user agent + timestamp DB'ye yazılır (audit log)."
    )
    @PreAuthorize("hasRole('STUDENT')")
    @PostMapping("/consent")
    public ResponseEntity<ConsentResponse> recordConsent(
            @Valid @RequestBody ConsentRequest request,
            HttpServletRequest httpReq
    ) {
        return ResponseEntity.ok(consentService.recordConsent(request, httpReq));
    }

    @Operation(
            summary = "Sınav öncesi kimlik kontrolü (yüz doğrulama)",
            description = "Webcam'den alınan canlı foto, öğrencinin kayıtlı APPROVED selfie'siyle " +
                    "Python yüz tanıma servisi üzerinden karşılaştırılır. score >= threshold ise " +
                    "match=true döner ve sınava girişe izin verilir."
    )
    @PreAuthorize("hasRole('STUDENT')")
    @PostMapping("/identity-check")
    public ResponseEntity<IdentityCheckResponse> identityCheck(
            @Valid @RequestBody IdentityCheckRequest request
    ) {
        return ResponseEntity.ok(faceVerificationService.verifyIdentity(request));
    }
}