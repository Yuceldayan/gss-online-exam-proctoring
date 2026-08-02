package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.ProctoringEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface ProctoringEventRepository extends JpaRepository<ProctoringEvent, Long> {

    List<ProctoringEvent> findAllByExamIdOrderByEventTimeDesc(Long examId);

    List<ProctoringEvent> findAllBySessionIdOrderByEventTimeDesc(Long sessionId);

    List<ProctoringEvent> findAllByStudentIdOrderByEventTimeDesc(Long studentId);

    /**
     * Hafta 5.3 — Drill-down: bir sınavdaki tek bir öğrencinin event'leri.
     */
    List<ProctoringEvent> findAllByExamIdAndStudentIdOrderByEventTimeDesc(
            Long examId,
            Long studentId
    );

    /**
     * Faz 2 v3 — Cooldown mekanizması: son N saniye içinde aynı tipte event var mı?
     * Gaze ve ses event'leri her snapshot'ta tetiklenebilir, cooldown olmadan
     * dakikada 6 aynı event yazılır.
     */
    List<ProctoringEvent> findBySessionIdAndEventTypeAndEventTimeAfter(
            Long sessionId,
            String eventType,
            LocalDateTime after
    );
}