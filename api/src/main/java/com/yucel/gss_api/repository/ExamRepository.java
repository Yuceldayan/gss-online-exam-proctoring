package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.Exam;
import com.yucel.gss_api.entity.ExamStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ExamRepository extends JpaRepository<Exam, Long> {

    List<Exam> findByCreatedById(Long userId);

    // ✅ HAFTA 8 — UserStatsService için: öğretmenin kendi sınav sayısı
    long countByCreatedBy_Id(Long userId);

    // ✅ HAFTA 8 — UserStatsService için: öğretmenin status'a göre sınav sayısı
    long countByCreatedBy_IdAndStatus(Long userId, ExamStatus status);
}