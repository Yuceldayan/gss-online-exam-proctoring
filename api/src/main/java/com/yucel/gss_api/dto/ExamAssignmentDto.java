package com.yucel.gss_api.dto;

import com.yucel.gss_api.entity.ExamAssignmentStatus;
import java.time.LocalDateTime;

public record ExamAssignmentDto(
        Long assignmentId,
        Long examId,
        String username,
        Long studentId,
        String assignedByUsername,
        LocalDateTime assignedAt,
        ExamAssignmentStatus status,
        LocalDateTime startedAt,
        LocalDateTime submittedAt
) {}