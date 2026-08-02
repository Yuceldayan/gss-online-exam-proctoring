package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.ExamQuestion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ExamQuestionRepository extends JpaRepository<ExamQuestion, Long> {

    // ✅ Exam içindeki tüm sorular (TeacherService listExamQuestions kullanıyor)
    List<ExamQuestion> findByExamId(Long examId);

    // ✅ TeacherService add/remove için lazım
    Optional<ExamQuestion> findByExamIdAndQuestionId(Long examId, Long questionId);

    // ✅ StudentExamService paper sırasını korumak için (orderIndex'e göre)
    @Query("""
        select eq.question.id
        from ExamQuestion eq
        where eq.exam.id = :examId
        order by eq.orderIndex asc, eq.id asc
    """)
    List<Long> findQuestionIdsOrderedForExam(@Param("examId") Long examId);

    // (opsiyonel) sınavdaki toplam puan vb. lazım olursa
    @Query("""
        select coalesce(sum(eq.points), 0)
        from ExamQuestion eq
        where eq.exam.id = :examId
    """)
    Integer sumPointsByExamId(@Param("examId") Long examId);
}