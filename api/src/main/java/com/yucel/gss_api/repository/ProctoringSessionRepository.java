package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.ProctoringSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProctoringSessionRepository extends JpaRepository<ProctoringSession, Long> {

    /**
     * Bir sınavdaki TÜM proctoring oturumlarını döner.
     * Bir öğrencinin birden fazla session'ı olabilir (sınava tekrar girdiğinde),
     * bu yüzden student bazlı gruplama service katmanında yapılır.
     *
     * Hafta 5 — Teacher Risk Overview için kullanılır.
     */
    List<ProctoringSession> findAllByExamId(Long examId);
}