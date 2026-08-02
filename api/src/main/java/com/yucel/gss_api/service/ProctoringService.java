package com.yucel.gss_api.service;

import com.yucel.gss_api.dto.ExamRiskOverviewResponse;
import com.yucel.gss_api.dto.ProctoringEventRequest;
import com.yucel.gss_api.dto.ProctoringEventResponse;
import com.yucel.gss_api.dto.StudentRiskRowDto;
import com.yucel.gss_api.entity.*;
import com.yucel.gss_api.exception.ConflictException;
import com.yucel.gss_api.exception.ForbiddenException;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.proctoring.ProctoringEventType;
import com.yucel.gss_api.proctoring.ProctoringSeverity;
import com.yucel.gss_api.repository.ExamAssignmentRepository;
import com.yucel.gss_api.repository.ExamRepository;
import com.yucel.gss_api.repository.ProctoringEventRepository;
import com.yucel.gss_api.repository.ProctoringSessionRepository;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.security.SecurityUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Proctoring servisi.
 *
 * GÜVENLİK KONTROLLERİ:
 *  1) startSession              → atama + sınav durumu + kullanıcı rolü
 *  2) logEvent                  → ownership; whitelist; server-side severity
 *                                 + FULLSCREEN_VIOLATION_TERMINATED için
 *                                   otomatik assignment finalize (re-entry'i engeller)
 *  3) finishSession             → ownership
 *  4) getEventsByExam           → exam.createdBy == currentUser veya ADMIN
 *  5) getRiskOverview           → aynı ownership (Hafta 5.1)
 *  6) getEventsByExamAndStudent → aynı ownership (Hafta 5.3)
 */
@Service
public class ProctoringService {

    // Risk eşikleri (PDF tablosu: 0-50 / 50-100 / 100+ / 150+)
    private static final int THRESHOLD_SUSPICIOUS = 50;
    private static final int THRESHOLD_HIGH_RISK = 100;
    private static final int THRESHOLD_CHEATING_LIKELY = 150;

    // FIX: Sunucu tarafında re-entry'i engelleyen violation event tipi
    private static final String EVENT_TERMINATED = "FULLSCREEN_VIOLATION_TERMINATED";

    private final ProctoringSessionRepository sessionRepository;
    private final ProctoringEventRepository eventRepository;
    private final UserRepository userRepository;
    private final ExamAssignmentRepository examAssignmentRepository;
    private final ExamRepository examRepository;

    public ProctoringService(
            ProctoringSessionRepository sessionRepository,
            ProctoringEventRepository eventRepository,
            UserRepository userRepository,
            ExamAssignmentRepository examAssignmentRepository,
            ExamRepository examRepository
    ) {
        this.sessionRepository = sessionRepository;
        this.eventRepository = eventRepository;
        this.userRepository = userRepository;
        this.examAssignmentRepository = examAssignmentRepository;
        this.examRepository = examRepository;
    }

    // =====================================================
    // START SESSION
    // =====================================================
    @Transactional
    public Long startSession(Long examId) {
        if (examId == null) {
            throw new ForbiddenException("examId zorunlu.");
        }

        User user = currentUser();

        if (user.getRole() != Role.STUDENT) {
            throw new ForbiddenException("Sadece öğrenciler sınav oturumu başlatabilir.");
        }

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new NotFoundException("Sınav bulunamadı."));

        if (exam.getStatus() != ExamStatus.PUBLISHED) {
            throw new ConflictException("Sınav aktif değil.");
        }

        ExamAssignment assignment = examAssignmentRepository
                .findByExam_IdAndStudent_Id(examId, user.getId())
                .orElseThrow(() -> new ForbiddenException("Bu sınava atanmış değilsiniz."));

        if (assignment.getStatus() != ExamAssignmentStatus.STARTED) {
            throw new ConflictException(
                "Proctoring oturumu başlatılamaz. Önce sınavı başlatmalısınız (status="
                + assignment.getStatus() + ")"
            );
        }

        ProctoringSession session = new ProctoringSession();
        session.setExamId(examId);
        session.setStudentId(user.getId());
        session.setStartedAt(LocalDateTime.now());
        session.setRiskScore(0);

        return sessionRepository.save(session).getId();
    }

    // =====================================================
    // LOG EVENT
    // =====================================================
    @Transactional
    public void logEvent(ProctoringEventRequest request) {
        if (request == null || request.getSessionId() == null || request.getEventType() == null) {
            throw new ForbiddenException("Geçersiz event payload.");
        }

        if (!ProctoringEventType.isValid(request.getEventType())) {
            throw new ForbiddenException("Tanınmayan event_type: " + request.getEventType());
        }

        User user = currentUser();

        ProctoringSession session = sessionRepository.findById(request.getSessionId())
                .orElseThrow(() -> new NotFoundException("Proctoring oturumu bulunamadı."));

        if (!session.getStudentId().equals(user.getId())) {
            throw new ForbiddenException("Bu oturum size ait değil.");
        }

        // NOT: Daha önce session.endedAt != null ise event girmeyi engelliyorduk.
        // Ama FULLSCREEN_VIOLATION_TERMINATED event'ı session'ı kapatmadan önce
        // gelmesi gerekiyor, bu yüzden bu kontrol aynen kalıyor.
        if (session.getEndedAt() != null) {
            throw new ConflictException("Oturum kapatılmış, event eklenemez.");
        }

        Long examId = session.getExamId();
        int severity = ProctoringSeverity.forEvent(request.getEventType());

        ProctoringEvent event = new ProctoringEvent();
        event.setSessionId(session.getId());
        event.setExamId(examId);
        event.setStudentId(user.getId());
        event.setEventType(request.getEventType());
        event.setEventTime(LocalDateTime.now());
        event.setSeverity(severity);
        event.setRiskDelta(severity);
        event.setCreatedAt(LocalDateTime.now());
        event.setMetadata(request.getMetadata());

        eventRepository.save(event);

        int current = session.getRiskScore() == null ? 0 : session.getRiskScore();
        session.setRiskScore(current + severity);
        sessionRepository.save(session);

        // ═════════════════════════════════════════════════════════════════
        // FIX: FULLSCREEN_VIOLATION_TERMINATED event'i geldiyse
        // ═════════════════════════════════════════════════════════════════
        // Frontend, 3 ihlal sonrası bu event'i fırlatıyor. Backend tarafında:
        //   1) Assignment'ı SUBMITTED yap → öğrenci re-enter edemesin
        //   2) Session'ı kapat → daha fazla event yazılamasın
        //   3) Score'u 0'a sabitle (cevaplar progressive kaydedilmediği için)
        //
        // Bu, frontend'in submitExam çağrısının başarılı olmasına bağlı DEĞİL.
        // Submit @Valid validation'a takılsa bile assignment kapanmış oluyor.
        if (EVENT_TERMINATED.equals(request.getEventType())) {
            finalizeAssignmentDueToViolation(examId, user.getId(), session);
        }
    }

    // FIX: Yardımcı method — violation sonrası assignment kapatma
    private void finalizeAssignmentDueToViolation(Long examId, Long studentId, ProctoringSession session) {
        examAssignmentRepository
            .findByExam_IdAndStudent_Id(examId, studentId)
            .ifPresent(assignment -> {
                // Sadece STARTED durumdayken kapat (zaten SUBMITTED ise dokunma)
                if (assignment.getStatus() == ExamAssignmentStatus.STARTED) {
                    assignment.setStatus(ExamAssignmentStatus.SUBMITTED);
                    assignment.setSubmittedAt(LocalDateTime.now());

                    // Score alanları null ise sıfırla
                    if (assignment.getScore() == null) {
                        assignment.setScore(0);
                    }
                    if (assignment.getCorrectCount() == null) {
                        assignment.setCorrectCount(0);
                    }
                    if (assignment.getTotalQuestions() == null) {
                        assignment.setTotalQuestions(0);
                    }

                    examAssignmentRepository.save(assignment);
                }
            });

        // Session'ı kapat — bundan sonra event eklenemesin
        if (session.getEndedAt() == null) {
            session.setEndedAt(LocalDateTime.now());
            sessionRepository.save(session);
        }
    }

    // =====================================================
    // FINISH SESSION
    // =====================================================
    @Transactional
    public void finishSession(Long sessionId) {
        User user = currentUser();

        ProctoringSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new NotFoundException("Proctoring oturumu bulunamadı."));

        if (!session.getStudentId().equals(user.getId())) {
            throw new ForbiddenException("Bu oturum size ait değil.");
        }

        if (session.getEndedAt() == null) {
            session.setEndedAt(LocalDateTime.now());
            sessionRepository.save(session);
        }
    }

    // =====================================================
    // GET EVENTS BY EXAM (teacher/admin)
    // =====================================================
    @Transactional(readOnly = true)
    public List<ProctoringEventResponse> getEventsByExamId(Long examId) {
        assertTeacherCanReadExam(examId);

        List<ProctoringEvent> events = eventRepository.findAllByExamIdOrderByEventTimeDesc(examId);

        List<Long> studentIds = events.stream()
                .map(ProctoringEvent::getStudentId)
                .distinct()
                .toList();

        Map<Long, String> usernameMap = userRepository.findAllById(studentIds)
                .stream()
                .collect(Collectors.toMap(User::getId, User::getUsername));

        return events.stream()
                .map(event -> toEventResponse(event, usernameMap.getOrDefault(event.getStudentId(), "unknown")))
                .toList();
    }

    // =====================================================
    // HAFTA 5.3 — GET EVENTS BY EXAM + STUDENT (drill-down)
    // =====================================================
    @Transactional(readOnly = true)
    public List<ProctoringEventResponse> getEventsByExamAndStudent(Long examId, Long studentId) {
        assertTeacherCanReadExam(examId);

        if (studentId == null) {
            throw new ForbiddenException("studentId zorunlu.");
        }

        String username = userRepository.findById(studentId)
                .map(User::getUsername)
                .orElse("unknown");

        List<ProctoringEvent> events = eventRepository
                .findAllByExamIdAndStudentIdOrderByEventTimeDesc(examId, studentId);

        return events.stream()
                .map(event -> toEventResponse(event, username))
                .toList();
    }

    // =====================================================
    // HAFTA 5.1 — RISK OVERVIEW
    // =====================================================
    @Transactional(readOnly = true)
    public ExamRiskOverviewResponse getRiskOverview(Long examId) {
        Exam exam = assertTeacherCanReadExam(examId);

        List<ProctoringSession> sessions = sessionRepository.findAllByExamId(examId);

        if (sessions.isEmpty()) {
            return new ExamRiskOverviewResponse(examId, exam.getTitle(), 0, List.of());
        }

        Map<Long, Integer> riskByStudent = new HashMap<>();
        Map<Long, Integer> sessionCountByStudent = new HashMap<>();

        for (ProctoringSession s : sessions) {
            Long sid = s.getStudentId();
            int r = s.getRiskScore() == null ? 0 : s.getRiskScore();
            riskByStudent.merge(sid, r, Integer::sum);
            sessionCountByStudent.merge(sid, 1, Integer::sum);
        }

        List<ProctoringEvent> events = eventRepository.findAllByExamIdOrderByEventTimeDesc(examId);

        Map<Long, Integer> eventCountByStudent = new HashMap<>();
        Map<Long, LocalDateTime> lastEventAtByStudent = new HashMap<>();

        for (ProctoringEvent e : events) {
            Long sid = e.getStudentId();
            eventCountByStudent.merge(sid, 1, Integer::sum);
            lastEventAtByStudent.putIfAbsent(sid, e.getEventTime());
        }

        List<Long> studentIds = new ArrayList<>(riskByStudent.keySet());
        Map<Long, String> usernameMap = userRepository.findAllById(studentIds)
                .stream()
                .collect(Collectors.toMap(User::getId, User::getUsername));

        List<StudentRiskRowDto> rows = studentIds.stream()
                .map(sid -> {
                    int risk = riskByStudent.getOrDefault(sid, 0);
                    StudentRiskRowDto row = new StudentRiskRowDto();
                    row.setStudentId(sid);
                    row.setUsername(usernameMap.getOrDefault(sid, "unknown"));
                    row.setRiskScore(risk);
                    row.setEventCount(eventCountByStudent.getOrDefault(sid, 0));
                    row.setSessionCount(sessionCountByStudent.getOrDefault(sid, 0));
                    row.setLastEventAt(lastEventAtByStudent.get(sid));
                    row.setStatus(computeStatus(risk));
                    return row;
                })
                .sorted(Comparator.comparingInt(StudentRiskRowDto::getRiskScore).reversed())
                .toList();

        return new ExamRiskOverviewResponse(examId, exam.getTitle(), rows.size(), rows);
    }

    // =====================================================
    // Helpers
    // =====================================================

    /** Teacher kendi sınavı; Admin hepsi; Student görmez. */
    private Exam assertTeacherCanReadExam(Long examId) {
        User user = currentUser();

        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new NotFoundException("Sınav bulunamadı."));

        if (user.getRole() == Role.TEACHER) {
            if (exam.getCreatedBy() == null || !exam.getCreatedBy().getId().equals(user.getId())) {
                throw new ForbiddenException("Sadece kendi sınavlarınızın verisini görebilirsiniz.");
            }
        } else if (user.getRole() != Role.ADMIN) {
            throw new ForbiddenException("Yetkiniz yok.");
        }

        return exam;
    }

    /** Entity → DTO mapper. Username dışarıdan verilir (lookup tekrarını önlemek için). */
    private ProctoringEventResponse toEventResponse(ProctoringEvent event, String username) {
        ProctoringEventResponse dto = new ProctoringEventResponse();
        dto.setId(event.getId());
        dto.setSessionId(event.getSessionId());
        dto.setExamId(event.getExamId());
        dto.setStudentId(event.getStudentId());
        dto.setUsername(username);
        dto.setEventType(event.getEventType());
        dto.setEventTime(event.getEventTime());
        dto.setSeverity(event.getSeverity());
        dto.setMetadata(event.getMetadata() != null ? event.getMetadata() : "{}");
        return dto;
    }

    private static String computeStatus(int riskScore) {
        if (riskScore >= THRESHOLD_CHEATING_LIKELY) return "CHEATING_LIKELY";
        if (riskScore >= THRESHOLD_HIGH_RISK)        return "HIGH_RISK";
        if (riskScore >= THRESHOLD_SUSPICIOUS)       return "SUSPICIOUS";
        return "NORMAL";
    }

    private User currentUser() {
        String username = SecurityUtil.getCurrentUsername();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new NotFoundException("Kullanıcı bulunamadı: " + username));
    }
}