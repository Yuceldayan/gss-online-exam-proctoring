package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.AssignmentListItemResponse;
import com.yucel.gss_api.dto.AssignmentUploadResponse;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.service.ExamAssignmentService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/exams")
public class ExamAssignmentController {

    private final ExamAssignmentService examAssignmentService;
    private final UserRepository userRepository;

    public ExamAssignmentController(ExamAssignmentService examAssignmentService, UserRepository userRepository) {
        this.examAssignmentService = examAssignmentService;
        this.userRepository = userRepository;
    }

    @PreAuthorize("hasAnyRole('TEACHER','ADMIN')")
    @PostMapping("/{examId}/assignments/upload")
    public ResponseEntity<AssignmentUploadResponse> uploadAssignments(
            @PathVariable Long examId,
            @RequestParam("file") MultipartFile file
    ) {
        User currentUser = getCurrentUser();
        return ResponseEntity.ok(examAssignmentService.uploadAndAssignByCsv(examId, file, currentUser));
    }

    @PreAuthorize("hasAnyRole('TEACHER','ADMIN')")
    @GetMapping("/{examId}/assignments")
    public ResponseEntity<List<AssignmentListItemResponse>> listAssignments(@PathVariable Long examId) {
        User currentUser = getCurrentUser();
        return ResponseEntity.ok(examAssignmentService.listAssignmentsForExam(examId, currentUser));
    }

    private User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String username = auth.getName();

        return userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("Current user not found: " + username));
    }
}
