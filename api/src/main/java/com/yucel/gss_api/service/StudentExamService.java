package com.yucel.gss_api.service;

import com.yucel.gss_api.dto.ExamPaperDto;
import com.yucel.gss_api.dto.SubmitExamRequest;
import com.yucel.gss_api.dto.SubmitExamResponse;
import com.yucel.gss_api.entity.*;
import com.yucel.gss_api.repository.*;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class StudentExamService {

    private final ExamRepository examRepository;
    private final ExamAssignmentRepository examAssignmentRepository;
    private final ExamQuestionRepository examQuestionRepository;
    private final QuestionRepository questionRepository;
    private final QuestionOptionRepository questionOptionRepository;
    private final ExamAnswerRepository examAnswerRepository;

    public StudentExamService(
            ExamRepository examRepository,
            ExamAssignmentRepository examAssignmentRepository,
            ExamQuestionRepository examQuestionRepository,
            QuestionRepository questionRepository,
            QuestionOptionRepository questionOptionRepository,
            ExamAnswerRepository examAnswerRepository
    ) {
        this.examRepository = examRepository;
        this.examAssignmentRepository = examAssignmentRepository;
        this.examQuestionRepository = examQuestionRepository;
        this.questionRepository = questionRepository;
        this.questionOptionRepository = questionOptionRepository;
        this.examAnswerRepository = examAnswerRepository;
    }

    // =====================================================
    // GET EXAM PAPER
    // =====================================================
    @Transactional
    public ExamPaperDto getExamPaper(Long examId, Long studentId) {

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Exam not found"));

        if (exam.getStatus() != ExamStatus.PUBLISHED) {
            throw new RuntimeException("Exam is not published");
        }

        ExamAssignment assignment = examAssignmentRepository
                .findByExam_IdAndStudent_Id(examId, studentId)
                .orElseThrow(() -> new RuntimeException("You are not assigned to this exam"));

        if (assignment.getStatus() == ExamAssignmentStatus.SUBMITTED) {
            throw new RuntimeException("Exam already submitted");
        }
        if (assignment.getStatus() == ExamAssignmentStatus.EXPIRED) {
            throw new RuntimeException("Exam expired");
        }

        int durationMin = exam.getDurationMinutes();

        // ✅ FIX: Sınavın asıl bitiş zamanı (exam.endAt) ile öğrencinin
        // duration-based deadline'ını karşılaştır — hangisi önceyse o.
        // Örnek: Sınav 18:00-19:00, öğrenci 18:50'de girdi → deadline 19:00 olmalı (19:50 değil!).
        LocalDateTime effectiveDeadline = null;
        if (assignment.getStatus() == ExamAssignmentStatus.STARTED
                && assignment.getStartedAt() != null
                && durationMin > 0) {

            LocalDateTime durationBased = assignment.getStartedAt().plusMinutes(durationMin);
            LocalDateTime examEnd = exam.getEndAt();

            if (examEnd != null && examEnd.isBefore(durationBased)) {
                effectiveDeadline = examEnd;
            } else {
                effectiveDeadline = durationBased;
            }

            if (LocalDateTime.now().isAfter(effectiveDeadline)) {
                assignment.setStatus(ExamAssignmentStatus.EXPIRED);
                examAssignmentRepository.save(assignment);
                throw new RuntimeException("Exam time is over");
            }
        }

        // ✅ 1) ordered question ids
        List<Long> qIds = examQuestionRepository.findQuestionIdsOrderedForExam(examId);
        if (qIds.isEmpty()) throw new RuntimeException("Exam has no questions");

        // ✅ 2) fetch questions + options (single query)
        List<Question> fetched = questionRepository.findByIdInWithOptions(qIds);

        // ✅ 3) keep order
        Map<Long, Question> byId = fetched.stream()
                .collect(Collectors.toMap(Question::getId, q -> q, (a, b) -> a));

        List<Question> questionsOrdered = new ArrayList<>();
        for (Long id : qIds) {
            Question q = byId.get(id);
            if (q != null) questionsOrdered.add(q);
        }

        List<ExamPaperDto.QuestionDto> qDtos = questionsOrdered.stream().map(q -> {
    String text = q.getContent();

    List<ExamPaperDto.OptionDto> optDtos = q.getOptions().stream()
            .sorted(Comparator.comparing(o -> o.getLabel() == null ? "" : o.getLabel()))
            .map(o -> new ExamPaperDto.OptionDto(o.getId(), o.getText()))
            .toList();

    // ✅ YENİ — soru'nun kod ve görsel alanlarını DTO'ya tasi
    return new ExamPaperDto.QuestionDto(
            q.getId(),
            text,
            q.getCodeBlock(),   // null olabilir, sorun degil
            q.getImageUrl(),    // null olabilir, sorun degil
            optDtos
    );
}).toList();

        return new ExamPaperDto(
                exam.getId(),
                exam.getTitle(),
                durationMin,
                assignment.getStartedAt(),
                effectiveDeadline,  // ✅ FIX: frontend bunu kullanarak doğru süre hesaplar
                qDtos
        );
    }

    // =====================================================
    // SUBMIT EXAM
    // =====================================================
    @Transactional
    public SubmitExamResponse submitExam(Long examId, Long studentId, SubmitExamRequest req) {

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new RuntimeException("Exam not found"));

        if (exam.getStatus() != ExamStatus.PUBLISHED) {
            throw new RuntimeException("Exam is not published");
        }

        ExamAssignment assignment = examAssignmentRepository
                .findByExam_IdAndStudent_Id(examId, studentId)
                .orElseThrow(() -> new RuntimeException("You are not assigned to this exam"));

        if (assignment.getStatus() == ExamAssignmentStatus.SUBMITTED) {
            throw new RuntimeException("Exam already submitted");
        }
        if (assignment.getStatus() == ExamAssignmentStatus.EXPIRED) {
            throw new RuntimeException("Exam expired");
        }
        if (assignment.getStatus() != ExamAssignmentStatus.STARTED) {
            throw new RuntimeException("Exam must be STARTED before submit");
        }
        if (assignment.getStartedAt() == null) {
            throw new RuntimeException("startedAt is missing");
        }

        int duration = exam.getDurationMinutes();
        if (duration > 0) {
            // ✅ FIX: examEndAt'i de hesaba kat (aynı mantık getExamPaper'da)
            LocalDateTime durationBased = assignment.getStartedAt().plusMinutes(duration);
            LocalDateTime examEnd = exam.getEndAt();
            LocalDateTime effectiveDeadline =
                    (examEnd != null && examEnd.isBefore(durationBased)) ? examEnd : durationBased;

            if (LocalDateTime.now().isAfter(effectiveDeadline)) {
                assignment.setStatus(ExamAssignmentStatus.EXPIRED);
                examAssignmentRepository.save(assignment);
                throw new RuntimeException("Exam time is over");
            }
        }

        Map<Long, Long> answerMap = req.answers().stream()
                .collect(Collectors.toMap(
                        SubmitExamRequest.AnswerDto::questionId,
                        SubmitExamRequest.AnswerDto::optionId,
                        (a, b) -> b
                ));

        List<Long> qIds = examQuestionRepository.findQuestionIdsOrderedForExam(examId);
        if (qIds.isEmpty()) throw new RuntimeException("Exam has no questions");

        List<Question> questions = questionRepository.findByIdInWithOptions(qIds);
        Map<Long, Question> byId = questions.stream()
                .collect(Collectors.toMap(Question::getId, q -> q, (a, b) -> a));

        // UPSERT answers
        for (Long qId : qIds) {
            Question q = byId.get(qId);
            if (q == null) continue;

            Long selectedOptionId = answerMap.get(q.getId());
            if (selectedOptionId == null) continue;

            QuestionOption opt = questionOptionRepository.findById(selectedOptionId)
                    .orElseThrow(() -> new RuntimeException("Option not found"));

            if (opt.getQuestion() == null || !opt.getQuestion().getId().equals(q.getId())) {
                throw new RuntimeException("Option does not belong to question");
            }

            Optional<ExamAnswer> existing = examAnswerRepository
                    .findByExamAssignmentIdAndQuestionId(assignment.getId(), q.getId());

            if (existing.isPresent()) {
                existing.get().setSelectedOption(opt);
            } else {
                examAnswerRepository.save(new ExamAnswer(assignment, q, opt));
            }
        }

        // Score
        List<ExamAnswer> savedAnswers = examAnswerRepository.findByExamAssignmentId(assignment.getId());
        Map<Long, ExamAnswer> savedByQuestionId = savedAnswers.stream()
                .collect(Collectors.toMap(a -> a.getQuestion().getId(), a -> a, (a, b) -> a));

        int correctCount = 0;
        int totalQuestions = qIds.size();

        for (Long qId : qIds) {
            ExamAnswer ans = savedByQuestionId.get(qId);
            if (ans == null) continue;

            QuestionOption chosen = ans.getSelectedOption();
            if (chosen != null && Boolean.TRUE.equals(chosen.getCorrect())) {
                correctCount++;
            }
        }

        int score = correctCount;

        assignment.setStatus(ExamAssignmentStatus.SUBMITTED);
        assignment.setSubmittedAt(LocalDateTime.now());

        // ✅ sonuçları DB’ye yaz
        assignment.setScore(score);
        assignment.setCorrectCount(correctCount);
        assignment.setTotalQuestions(totalQuestions);

        examAssignmentRepository.save(assignment);

        return new SubmitExamResponse(score, totalQuestions, correctCount);
    }
}