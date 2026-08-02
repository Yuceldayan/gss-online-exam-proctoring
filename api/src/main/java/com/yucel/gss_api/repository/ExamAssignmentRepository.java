package com.yucel.gss_api.repository;

import com.yucel.gss_api.dto.TeacherExamResultItemDto;
import com.yucel.gss_api.entity.ExamAssignment;
import com.yucel.gss_api.entity.ExamAssignmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ExamAssignmentRepository extends JpaRepository<ExamAssignment, Long> {

    boolean existsByExam_IdAndStudent_Id(Long examId, Long studentId);

    Optional<ExamAssignment> findByExam_IdAndStudent_Id(Long examId, Long studentId);

    // ✅ HAFTA 8 — StudentStats için: öğrencinin toplam atama sayısı
    long countByStudent_Id(Long studentId);

    // ✅ HAFTA 8 — StudentStats için: status'a göre filtreli sayı (COMPLETED/PENDING vs.)
    long countByStudent_IdAndStatus(Long studentId, ExamAssignmentStatus status);

    @Query("""
        select ea
        from ExamAssignment ea
        join fetch ea.student s
        join fetch ea.assignedBy ab
        join fetch ea.exam ex
        where ex.id = :examId
        order by ea.assignedAt desc
    """)
    List<ExamAssignment> findAllByExamIdFetchAll(@Param("examId") Long examId);

    @Query("""
        select ea
        from ExamAssignment ea
        join fetch ea.exam ex
        where ea.student.id = :studentId
        order by ex.startAt desc
    """)
    List<ExamAssignment> findAllByStudentIdFetchExam(@Param("studentId") Long studentId);

    // ✅ TEACHER RESULTS (DTO projection)
    @Query("""
        select new com.yucel.gss_api.dto.TeacherExamResultItemDto(
            ea.id,
            s.id,
            s.username,
            ea.status,
            ea.assignedAt,
            ea.startedAt,
            ea.submittedAt,
            ea.score,
            ea.correctCount,
            ea.totalQuestions
        )
        from ExamAssignment ea
        join ea.student s
        join ea.exam ex
        where ex.id = :examId
        order by ea.submittedAt desc nulls last, ea.startedAt desc nulls last, ea.assignedAt desc
    """)
    List<TeacherExamResultItemDto> findResultsForExam(@Param("examId") Long examId);
}