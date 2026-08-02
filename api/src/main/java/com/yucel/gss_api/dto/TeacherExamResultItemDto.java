package com.yucel.gss_api.dto;

import com.yucel.gss_api.entity.ExamAssignmentStatus;
import java.time.LocalDateTime;

public class TeacherExamResultItemDto {

    public Long assignmentId;
    public Long studentId;
    public String username;
    public ExamAssignmentStatus assignmentStatus;
    public LocalDateTime assignedAt;
    public LocalDateTime startedAt;
    public LocalDateTime submittedAt;
    public Integer score;
    public Integer correctCount;
    public Integer totalQuestions;

    public TeacherExamResultItemDto(
            Long assignmentId,
            Long studentId,
            String username,
            ExamAssignmentStatus assignmentStatus,
            LocalDateTime assignedAt,
            LocalDateTime startedAt,
            LocalDateTime submittedAt,
            Integer score,
            Integer correctCount,
            Integer totalQuestions
    ) {
        this.assignmentId = assignmentId;
        this.studentId = studentId;
        this.username = username;
        this.assignmentStatus = assignmentStatus;
        this.assignedAt = assignedAt;
        this.startedAt = startedAt;
        this.submittedAt = submittedAt;
        this.score = score;
        this.correctCount = correctCount;
        this.totalQuestions = totalQuestions;
    }
}