package com.yucel.gss_api.service;

import com.yucel.gss_api.dto.TeacherExamResultItemDto;
import com.yucel.gss_api.entity.Exam;
import com.yucel.gss_api.entity.Role;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.repository.ExamAssignmentRepository;
import com.yucel.gss_api.repository.ExamRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class TeacherExamResultsService {

    private final ExamRepository examRepository;
    private final ExamAssignmentRepository examAssignmentRepository;

    public TeacherExamResultsService(ExamRepository examRepository,
                                    ExamAssignmentRepository examAssignmentRepository) {
        this.examRepository = examRepository;
        this.examAssignmentRepository = examAssignmentRepository;
    }

    @Transactional(readOnly = true)
    public List<TeacherExamResultItemDto> listResults(Long examId, User currentUser) {

        if (examId == null) throw new IllegalArgumentException("examId boş olamaz");
        if (currentUser == null) throw new RuntimeException("currentUser null geldi");

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Exam not found: " + examId));

        // Teacher sadece kendi sınavının sonucunu görsün (Admin serbest)
        if (currentUser.getRole() == Role.TEACHER) {
            if (exam.getCreatedBy() == null || exam.getCreatedBy().getId() == null) {
                throw new RuntimeException("Exam owner not found");
            }
            if (!exam.getCreatedBy().getId().equals(currentUser.getId())) {
                throw new RuntimeException("You can view results only for your own exams.");
            }
        }

        return examAssignmentRepository.findResultsForExam(examId);
    }
}