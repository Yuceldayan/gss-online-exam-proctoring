package com.yucel.gss_api.controller;

import com.yucel.gss_api.dto.TeacherExamResultItemDto;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.service.TeacherExamResultsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/teacher")
public class TeacherExamResultsController {

    private final TeacherExamResultsService teacherExamResultsService;
    private final UserRepository userRepository;

    public TeacherExamResultsController(
            TeacherExamResultsService teacherExamResultsService,
            UserRepository userRepository
    ) {
        this.teacherExamResultsService = teacherExamResultsService;
        this.userRepository = userRepository;
    }

    @PreAuthorize("hasAnyRole('TEACHER','ADMIN')")
    @GetMapping("/exams/{examId}/results")
    public ResponseEntity<List<TeacherExamResultItemDto>> listResults(@PathVariable Long examId) {
        User currentUser = getCurrentUser();
        List<TeacherExamResultItemDto> results = teacherExamResultsService.listResults(examId, currentUser);
        return ResponseEntity.ok(results);
    }

    private User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String username = auth.getName();

        return userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found: " + username));
    }
}