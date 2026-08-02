package com.yucel.gss_api.service;

import com.yucel.gss_api.dto.AssignedExamResponse;
import com.yucel.gss_api.dto.AssignmentListItemResponse;
import com.yucel.gss_api.dto.AssignmentUploadResponse;
import com.yucel.gss_api.entity.*;
import com.yucel.gss_api.exception.BadRequestException;
import com.yucel.gss_api.exception.ConflictException;
import com.yucel.gss_api.exception.ForbiddenException;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.ExamAssignmentRepository;
import com.yucel.gss_api.repository.ExamRepository;
import com.yucel.gss_api.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class ExamAssignmentService {

    private final ExamAssignmentRepository examAssignmentRepository;
    private final ExamRepository examRepository;
    private final UserRepository userRepository;
    private final ProctoringConsentService consentService;

    public ExamAssignmentService(
            ExamAssignmentRepository examAssignmentRepository,
            ExamRepository examRepository,
            UserRepository userRepository,
            ProctoringConsentService consentService
    ) {
        this.examAssignmentRepository = examAssignmentRepository;
        this.examRepository = examRepository;
        this.userRepository = userRepository;
        this.consentService = consentService;
    }

    // =====================================================
    // TEACHER/ADMIN: CSV UPLOAD -> ASSIGN
    // =====================================================
    @Transactional
    public AssignmentUploadResponse uploadAndAssignByCsv(Long examId, MultipartFile file, User currentUser) {
        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new NotFoundException("Sınav bulunamadı: " + examId));

        if (exam.getStatus() != ExamStatus.PUBLISHED) {
            throw new ConflictException("Sadece PUBLISHED durumdaki sınavlara öğrenci atanabilir.");
        }

        if (currentUser.getRole() == Role.TEACHER) {
            if (exam.getCreatedBy() == null || !exam.getCreatedBy().getId().equals(currentUser.getId())) {
                throw new ForbiddenException("Sadece kendi oluşturduğunuz sınavlara atama yapabilirsiniz.");
            }
        }

        Set<String> usernames = readUsernamesFromCsv(file);

        List<String> notFoundUsernames = new ArrayList<>();
        int alreadyAssignedCount = 0;
        List<ExamAssignment> toSave = new ArrayList<>();

        for (String username : usernames) {
            Optional<User> userOpt = userRepository.findByUsername(username);
            if (userOpt.isEmpty()) {
                notFoundUsernames.add(username);
                continue;
            }

            User student = userOpt.get();
            if (student.getRole() != Role.STUDENT) {
                notFoundUsernames.add(username);
                continue;
            }

            boolean exists = examAssignmentRepository.existsByExam_IdAndStudent_Id(examId, student.getId());
            if (exists) {
                alreadyAssignedCount++;
                continue;
            }

            ExamAssignment assignment = new ExamAssignment();
            assignment.setExam(exam);
            assignment.setStudent(student);
            assignment.setAssignedBy(currentUser);
            assignment.setStatus(ExamAssignmentStatus.ASSIGNED);
            assignment.setAssignedAt(LocalDateTime.now());

            toSave.add(assignment);
        }

        examAssignmentRepository.saveAll(toSave);

        return new AssignmentUploadResponse(
                toSave.size(),
                alreadyAssignedCount,
                notFoundUsernames
        );
    }

    // =====================================================
    // TEACHER/ADMIN: LIST ASSIGNMENTS FOR EXAM
    // =====================================================
    @Transactional(readOnly = true)
    public List<AssignmentListItemResponse> listAssignmentsForExam(Long examId, User currentUser) {
        Exam exam = examRepository.findById(examId)
                .orElseThrow(() -> new NotFoundException("Sınav bulunamadı: " + examId));

        if (currentUser.getRole() == Role.TEACHER) {
            if (exam.getCreatedBy() == null || !exam.getCreatedBy().getId().equals(currentUser.getId())) {
                throw new ForbiddenException("Sadece kendi oluşturduğunuz sınavın atamalarını görebilirsiniz.");
            }
        }

        return examAssignmentRepository.findAllByExamIdFetchAll(examId)
                .stream()
                .map(a -> new AssignmentListItemResponse(
                        a.getId(),
                        a.getStudent().getId(),
                        a.getStudent().getUsername(),
                        a.getStatus(),
                        a.getAssignedAt(),
                        a.getStartedAt(),
                        a.getSubmittedAt()
                ))
                .toList();
    }

    // =====================================================
    // STUDENT: MY ASSIGNED EXAMS
    // =====================================================
    @Transactional(readOnly = true)
    public List<AssignedExamResponse> getAssignedExamsForStudent(User student) {
        return examAssignmentRepository.findAllByStudentIdFetchExam(student.getId())
                .stream()
                .map(a -> new AssignedExamResponse(
                        a.getExam().getId(),
                        a.getExam().getTitle(),
                        a.getExam().getStatus(),
                        a.getExam().getStartAt(),
                        a.getExam().getEndAt(),
                        a.getStatus(),
                        a.getAssignedAt(),
                        a.getStartedAt()
                ))
                .toList();
    }

    // =====================================================
    // STUDENT: START EXAM
    // =====================================================
    @Transactional
    public void startExam(Long examId, User student) {
        ExamAssignment assignment = examAssignmentRepository
                .findByExam_IdAndStudent_Id(examId, student.getId())
                .orElseThrow(() -> new ForbiddenException("Bu sınava atanmış değilsiniz."));

        Exam exam = assignment.getExam();

        if (exam.getStatus() != ExamStatus.PUBLISHED) {
            throw new ConflictException("Sınav aktif değil.");
        }

        LocalDateTime now = LocalDateTime.now();
        if (now.isBefore(exam.getStartAt())) {
            throw new ConflictException("Sınav henüz başlamadı.");
        }
        if (now.isAfter(exam.getEndAt())) {
            throw new ConflictException("Sınav süresi bitmiş.");
        }

        ExamAssignmentStatus status = assignment.getStatus();

        if (status == ExamAssignmentStatus.STARTED) {
            return; // idempotent
        }
        if (status == ExamAssignmentStatus.SUBMITTED) {
            throw new ConflictException("Bu sınavı zaten gönderdiniz.");
        }
        if (status == ExamAssignmentStatus.EXPIRED) {
            throw new ConflictException("Bu sınav için süreniz dolmuş.");
        }
        if (status != ExamAssignmentStatus.ASSIGNED) {
            throw new ConflictException("Sınav başlatılabilir durumda değil: " + status);
        }

        // ✅ HAFTA 2: KVKK rıza zorunlu
        // Lobby'den geçmeden direkt /start çağırılırsa engellenir.
        if (!consentService.hasConsent(student.getId(), examId)) {
            throw new ConflictException(
                "Sınava başlamadan önce rıza metnini onaylamalısınız (lobby)."
            );
        }

        assignment.setStatus(ExamAssignmentStatus.STARTED);
        assignment.setStartedAt(now);
        examAssignmentRepository.save(assignment);
    }

    // =====================================================
    // CSV HELPERS
    // =====================================================
    private Set<String> readUsernamesFromCsv(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("CSV dosyası boş.");
        }

        String filename = file.getOriginalFilename();
        if (filename == null || !filename.toLowerCase().endsWith(".csv")) {
            throw new BadRequestException("Dosya .csv uzantılı olmalı.");
        }

        Set<String> usernames = new LinkedHashSet<>();

        try (BufferedReader br = new BufferedReader(
                new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8)
        )) {
            String headerLine = br.readLine();
            if (headerLine == null) throw new BadRequestException("CSV header satırı yok.");

            if (headerLine.startsWith("\uFEFF")) {
                headerLine = headerLine.substring(1);
            }

            String[] headers = headerLine.split(",");
            int usernameIndex = findColumnIndex(headers, "username");
            if (usernameIndex == -1) {
                throw new BadRequestException("CSV'de 'username' kolonu olmalı.");
            }

            String line;
            while ((line = br.readLine()) != null) {
                if (line.trim().isEmpty()) continue;
                String[] parts = line.split(",");
                if (usernameIndex >= parts.length) continue;
                String username = parts[usernameIndex].trim().replace("\"", "");
                if (!username.isEmpty()) usernames.add(username);
            }

            return usernames;

        } catch (BadRequestException e) {
            throw e;
        } catch (Exception e) {
            throw new BadRequestException("CSV okunamadı: " + e.getMessage());
        }
    }

    private int findColumnIndex(String[] headers, String columnName) {
        for (int i = 0; i < headers.length; i++) {
            String h = headers[i].trim().replace("\"", "");
            if (h.equalsIgnoreCase(columnName)) return i;
        }
        return -1;
    }
}
