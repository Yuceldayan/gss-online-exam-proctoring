package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.SnapshotAnalyzeRequest;
import com.yucel.gss_api.dto.SnapshotAnalyzeResponse;
import com.yucel.gss_api.service.ProctoringSnapshotService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Hafta 4 Adım 2 — Continuous Webcam Proctoring endpoint'i.
 *
 * Frontend (ExamPage) her N saniyede bir snapshot gönderir, biz Python servisine
 * yönlendiririz, anomaly varsa proctoring_events'a otomatik kayıt atarız.
 */
@RestController
@RequestMapping("/api/proctoring")
public class ProctoringSnapshotController {

    private final ProctoringSnapshotService snapshotService;

    public ProctoringSnapshotController(ProctoringSnapshotService snapshotService) {
        this.snapshotService = snapshotService;
    }

    @PreAuthorize("hasRole('STUDENT')")
    @PostMapping("/snapshot")
    public ResponseEntity<SnapshotAnalyzeResponse> analyzeSnapshot(
            @Valid @RequestBody SnapshotAnalyzeRequest request
    ) {
        return ResponseEntity.ok(snapshotService.analyzeSnapshot(request));
    }
}
