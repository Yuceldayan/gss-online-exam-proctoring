package com.yucel.gss_api.service;

import com.yucel.gss_api.dto.UserStatsResponse;
import com.yucel.gss_api.entity.ExamAssignmentStatus;
import com.yucel.gss_api.entity.ExamStatus;
import com.yucel.gss_api.entity.FaceEnrollment;
import com.yucel.gss_api.entity.FaceEnrollmentStatus;
import com.yucel.gss_api.entity.PasswordResetStatus;
import com.yucel.gss_api.entity.Role;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

/**
 * Profil sayfasında gösterilen rol-bazlı istatistikleri hesaplar.
 *
 * Her rol için sadece kendisini ilgilendiren alanlar doldurulur,
 * gerisi null kalır. Frontend null alanları render etmez.
 *
 * HAFTA 8 GÜNCELLEMESİ (kritik bug fix):
 *  Önceki sürüm TEACHER ve STUDENT için filtresiz count() çağırıyordu —
 *  yani öğretmen sistemdeki TÜM sınavları kendi sınavı olarak görüyordu.
 *  Artık repository tarafında countByCreatedBy_Id / countByStudent_Id
 *  filtreli sorguları kullanılıyor.
 */
@Service
public class UserStatsService {

    private final UserRepository userRepository;
    private final ExamRepository examRepository;
    private final ExamAssignmentRepository examAssignmentRepository;
    private final QuestionRepository questionRepository;
    private final FaceEnrollmentRepository faceEnrollmentRepository;
    private final PasswordResetRequestRepository passwordResetRequestRepository;

    public UserStatsService(UserRepository userRepository,
                            ExamRepository examRepository,
                            ExamAssignmentRepository examAssignmentRepository,
                            QuestionRepository questionRepository,
                            FaceEnrollmentRepository faceEnrollmentRepository,
                            PasswordResetRequestRepository passwordResetRequestRepository) {
        this.userRepository = userRepository;
        this.examRepository = examRepository;
        this.examAssignmentRepository = examAssignmentRepository;
        this.questionRepository = questionRepository;
        this.faceEnrollmentRepository = faceEnrollmentRepository;
        this.passwordResetRequestRepository = passwordResetRequestRepository;
    }

    @Transactional(readOnly = true)
    public UserStatsResponse forUser(User user) {
        UserStatsResponse res = new UserStatsResponse();
        res.role = user.getRole().name();

        switch (user.getRole()) {
            case ADMIN   -> fillAdmin(res);
            case TEACHER -> fillTeacher(res, user);
            case STUDENT -> fillStudent(res, user);
        }

        return res;
    }

    // ============================================================
    // ADMIN — sistem geneli sayımlar
    // ============================================================
    private void fillAdmin(UserStatsResponse res) {
        long admins   = userRepository.countByRole(Role.ADMIN);
        long teachers = userRepository.countByRole(Role.TEACHER);
        long students = userRepository.countByRole(Role.STUDENT);

        res.totalAdmins   = admins;
        res.totalTeachers = teachers;
        res.totalStudents = students;
        res.totalUsers    = admins + teachers + students;

        // ✅ FIX: stream filtresi yerine repository count
        res.pendingFaceEnrollments = faceEnrollmentRepository.countByStatus(FaceEnrollmentStatus.PENDING);
        res.pendingPasswordResets  = passwordResetRequestRepository.countByStatus(PasswordResetStatus.PENDING);

        res.totalExams = examRepository.count();
    }

    // ============================================================
    // TEACHER — KENDİ sınav ve soru sayıları
    // ============================================================
    private void fillTeacher(UserStatsResponse res, User user) {
        // ✅ FIX: artık createdBy filter'lı sayım
        res.myExamsTotal  = examRepository.countByCreatedBy_Id(user.getId());
        res.myExamsActive = examRepository.countByCreatedBy_IdAndStatus(
                user.getId(), ExamStatus.PUBLISHED);

        res.myQuestionsTotal = questionRepository.countByCreatedBy_Id(user.getId());
    }

    // ============================================================
    // STUDENT — KENDİ atama sayıları ve face enrollment durumu
    // ============================================================
    private void fillStudent(UserStatsResponse res, User user) {
        // ✅ FIX: student_id filter'lı sayım
        Long studentId = user.getId();

        long total      = examAssignmentRepository.countByStudent_Id(studentId);
        long submitted  = examAssignmentRepository.countByStudent_IdAndStatus(
                studentId, ExamAssignmentStatus.SUBMITTED);
        long assigned   = examAssignmentRepository.countByStudent_IdAndStatus(
                studentId, ExamAssignmentStatus.ASSIGNED);
        long started    = examAssignmentRepository.countByStudent_IdAndStatus(
                studentId, ExamAssignmentStatus.STARTED);

        res.myAssignmentsTotal     = total;
        res.myAssignmentsCompleted = submitted;
        // "Pending" = henüz tamamlanmamış (ASSIGNED veya STARTED)
        res.myAssignmentsPending   = assigned + started;

        // Yüz kayıt durumu
        Optional<FaceEnrollment> fe = faceEnrollmentRepository.findByUserId(studentId);
        res.myFaceEnrollmentStatus = fe
                .map(f -> f.getStatus().name())
                .orElse("NONE");
    }
}