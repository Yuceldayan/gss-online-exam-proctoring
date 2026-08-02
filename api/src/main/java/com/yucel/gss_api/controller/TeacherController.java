package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.AddQuestionToExamRequest;
import com.yucel.gss_api.dto.CreateExamRequest;
import com.yucel.gss_api.dto.CreateQuestionRequest;
import com.yucel.gss_api.dto.UpdateQuestionRequest;
import com.yucel.gss_api.dto.ExamQuestionResponse;
import com.yucel.gss_api.dto.ExamResponse;

import com.yucel.gss_api.entity.Exam;
import com.yucel.gss_api.entity.ExamQuestion;
import com.yucel.gss_api.entity.Question;
import com.yucel.gss_api.entity.User;

import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.service.TeacherService;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Teacher endpoints.
 * ⚠️ Eski dosyadaki InlineExceptionHandler @RestControllerAdvice KALDIRILDI.
 * Artık tek bir GlobalExceptionHandler var (exception/ paketinde).
 */
@RestController
@RequestMapping("/api/teacher")
@PreAuthorize("hasAnyRole('TEACHER','ADMIN')")
public class TeacherController {

    private final TeacherService teacherService;
    private final UserRepository userRepository;

    public TeacherController(TeacherService teacherService, UserRepository userRepository) {
        this.teacherService = teacherService;
        this.userRepository = userRepository;
    }

    @GetMapping("/ping")
    public String ping() {
        return "TEACHER_OK";
    }

    private User getCurrentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("Kullanıcı bulunamadı: " + username));
    }

    // =========================
    // QUESTION
    // =========================

    @PostMapping("/questions")
    public ResponseEntity<Question> createQuestion(@RequestBody CreateQuestionRequest request) {
        User teacher = getCurrentUser();
        return ResponseEntity.ok(teacherService.createQuestion(request, teacher));
    }

    @GetMapping("/questions")
    public ResponseEntity<List<Question>> listMyQuestions() {
        User teacher = getCurrentUser();
        return ResponseEntity.ok(teacherService.listMyQuestions(teacher));
    }

    @GetMapping("/questions/{questionId}")
    public ResponseEntity<Question> getQuestionDetail(@PathVariable Long questionId) {
        User teacher = getCurrentUser();
        return ResponseEntity.ok(teacherService.getMyQuestionDetail(questionId, teacher));
    }

    @PutMapping("/questions/{questionId}")
    public ResponseEntity<Question> updateQuestion(
            @PathVariable Long questionId,
            @RequestBody UpdateQuestionRequest request
    ) {
        User teacher = getCurrentUser();
        return ResponseEntity.ok(teacherService.updateQuestion(questionId, request, teacher));
    }

    @DeleteMapping("/questions/{questionId}")
    public ResponseEntity<String> deleteQuestion(@PathVariable Long questionId) {
        User teacher = getCurrentUser();
        teacherService.deleteQuestion(questionId, teacher);
        return ResponseEntity.ok("Soru silindi");
    }

    // =========================
    // EXAM
    // =========================

    @PostMapping("/exams")
    public ResponseEntity<ExamResponse> createExam(@RequestBody CreateExamRequest request) {
        User teacher = getCurrentUser();
        Exam created = teacherService.createExam(
                request.getTitle(),
                request.getDescription(),
                request.getDurationMinutes(),
                request.getStartAt(),
                request.getEndAt(),
                teacher
        );
        return ResponseEntity.ok(toExamResponse(created));
    }

    @GetMapping("/exams")
    public ResponseEntity<List<ExamResponse>> listMyExams() {
        User teacher = getCurrentUser();
        List<Exam> exams = teacherService.listMyExams(teacher);
        return ResponseEntity.ok(exams.stream().map(this::toExamResponse).toList());
    }

    @DeleteMapping("/exams/{examId}")
    public ResponseEntity<String> deleteExam(@PathVariable Long examId) {
        User teacher = getCurrentUser();
        teacherService.deleteExam(examId, teacher);
        return ResponseEntity.ok("Sınav silindi");
    }

    // =========================
    // EXAM - QUESTIONS
    // =========================

    @PostMapping("/exams/{examId}/questions")
    public ResponseEntity<ExamQuestionResponse> addQuestionToExam(
            @PathVariable Long examId,
            @RequestBody AddQuestionToExamRequest request
    ) {
        User teacher = getCurrentUser();
        ExamQuestion created = teacherService.addQuestionToExam(
                examId,
                request.getQuestionId(),
                request.getPoints(),
                request.getOrderIndex(),
                teacher
        );
        return ResponseEntity.ok(toExamQuestionResponse(created));
    }

    @DeleteMapping("/exams/{examId}/questions/{questionId}")
    public ResponseEntity<String> removeQuestionFromExam(
            @PathVariable Long examId,
            @PathVariable Long questionId
    ) {
        User teacher = getCurrentUser();
        teacherService.removeQuestionFromExam(examId, questionId, teacher);
        return ResponseEntity.ok("Soru sınavdan çıkarıldı");
    }

    @GetMapping("/exams/{examId}/questions")
    public ResponseEntity<List<ExamQuestionResponse>> listExamQuestions(@PathVariable Long examId) {
        User teacher = getCurrentUser();
        return ResponseEntity.ok(
                teacherService.listExamQuestions(examId, teacher)
                        .stream().map(this::toExamQuestionResponse).toList()
        );
    }

    // =========================
    // STATUS
    // =========================

    @PostMapping("/exams/{examId}/publish")
    public ResponseEntity<ExamResponse> publishExam(@PathVariable Long examId) {
        User teacher = getCurrentUser();
        return ResponseEntity.ok(toExamResponse(teacherService.publishExam(examId, teacher)));
    }

    @PostMapping("/exams/{examId}/close")
    public ResponseEntity<ExamResponse> closeExam(@PathVariable Long examId) {
        User teacher = getCurrentUser();
        return ResponseEntity.ok(toExamResponse(teacherService.closeExam(examId, teacher)));
    }

    // =========================
    // MAPPERS
    // =========================

    private ExamResponse toExamResponse(Exam e) {
        ExamResponse r = new ExamResponse();
        r.id = e.getId();
        r.title = e.getTitle();
        r.description = e.getDescription();
        r.durationMinutes = e.getDurationMinutes();
        r.startAt = e.getStartAt();
        r.endAt = e.getEndAt();
        r.status = (e.getStatus() != null) ? e.getStatus().name() : null;
        r.createdById = (e.getCreatedBy() != null) ? e.getCreatedBy().getId() : null;
        return r;
    }

    private ExamQuestionResponse toExamQuestionResponse(ExamQuestion eq) {
        ExamQuestionResponse r = new ExamQuestionResponse();
        r.id = eq.getId();
        r.examId = (eq.getExam() != null) ? eq.getExam().getId() : null;
        r.questionId = (eq.getQuestion() != null) ? eq.getQuestion().getId() : null;
        r.points = eq.getPoints();
        r.orderIndex = eq.getOrderIndex();
        return r;
    }
}
