package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.ExamAnswer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ExamAnswerRepository extends JpaRepository<ExamAnswer, Long> {
    List<ExamAnswer> findByExamAssignmentId(Long examAssignmentId);
    Optional<ExamAnswer> findByExamAssignmentIdAndQuestionId(Long examAssignmentId, Long questionId);
    void deleteByExamAssignmentId(Long examAssignmentId);

    // ✅ HAFTA 2 fix: Soru silmeden önce kontrol — bu soru herhangi bir öğrenci
    // tarafından cevaplanmış mı? Cevaplandıysa silme reddedilir (veri bütünlüğü).
    boolean existsByQuestion_Id(Long questionId);
}