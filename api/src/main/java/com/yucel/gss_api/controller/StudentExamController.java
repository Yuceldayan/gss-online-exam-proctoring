package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.AssignedExamResponse;
import com.yucel.gss_api.dto.ExamPaperDto;
import com.yucel.gss_api.dto.SubmitExamRequest;
import com.yucel.gss_api.dto.SubmitExamResponse;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.service.ExamAssignmentService;
import com.yucel.gss_api.service.StudentExamService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
@PreAuthorize("hasRole('STUDENT')")
public class StudentExamController {

    private final ExamAssignmentService examAssignmentService;
    private final StudentExamService studentExamService;
    private final UserRepository userRepository;

    public StudentExamController(
            ExamAssignmentService examAssignmentService,
            StudentExamService studentExamService,
            UserRepository userRepository
    ) {
        this.examAssignmentService = examAssignmentService;
        this.studentExamService = studentExamService;
        this.userRepository = userRepository;
    }

    // ✅ Student Dashboard: assigned exams
    @GetMapping("/me/assigned-exams")
    public ResponseEntity<List<AssignedExamResponse>> myAssignedExams() {
        User student = getCurrentUser();
        return ResponseEntity.ok(examAssignmentService.getAssignedExamsForStudent(student));
    }

    // ✅ Start Exam (assignment -> STARTED)
    @PostMapping("/exams/{examId}/start")
    public ResponseEntity<Void> startExam(@PathVariable Long examId) {
        User student = getCurrentUser();
        examAssignmentService.startExam(examId, student);
        return ResponseEntity.ok().build();
    }

    // ✅ Paper (questions + options) — doğru cevap dönmez
    @GetMapping("/exams/{examId}/paper")
    public ResponseEntity<ExamPaperDto> getPaper(@PathVariable Long examId) {
        User student = getCurrentUser();
        ExamPaperDto paper = studentExamService.getExamPaper(examId, student.getId());
        return ResponseEntity.ok(paper);
    }

    // ✅ Submit (answers -> score) — status SUBMITTED
    @PostMapping("/exams/{examId}/submit")
    public ResponseEntity<SubmitExamResponse> submitExam(
            @PathVariable Long examId,
            @RequestBody @Valid SubmitExamRequest req
    ) {
        User student = getCurrentUser();
        SubmitExamResponse resp = studentExamService.submitExam(examId, student.getId(), req);
        return ResponseEntity.ok(resp);
    }

    // ✅ current user (JWT -> username)
    private User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String username = auth.getName();

        return userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found: " + username));
    }
}
