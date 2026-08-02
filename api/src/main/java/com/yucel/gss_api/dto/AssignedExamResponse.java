package com.yucel.gss_api.dto;

import com.yucel.gss_api.entity.ExamAssignmentStatus;
import com.yucel.gss_api.entity.ExamStatus;

import java.time.LocalDateTime;

public class AssignedExamResponse {
    private Long examId;
    private String title;
    private ExamStatus examStatus;
    private LocalDateTime startAt;
    private LocalDateTime endAt;

    private ExamAssignmentStatus assignmentStatus;
    private LocalDateTime assignedAt;
    private LocalDateTime startedAt;

    public AssignedExamResponse(Long examId, String title, ExamStatus examStatus,
                               LocalDateTime startAt, LocalDateTime endAt,
                               ExamAssignmentStatus assignmentStatus,
                               LocalDateTime assignedAt, LocalDateTime startedAt) {
        this.examId = examId;
        this.title = title;
        this.examStatus = examStatus;
        this.startAt = startAt;
        this.endAt = endAt;
        this.assignmentStatus = assignmentStatus;
        this.assignedAt = assignedAt;
        this.startedAt = startedAt;
    }

    public Long getExamId() { return examId; }
    public String getTitle() { return title; }
    public ExamStatus getExamStatus() { return examStatus; }
    public LocalDateTime getStartAt() { return startAt; }
    public LocalDateTime getEndAt() { return endAt; }
    public ExamAssignmentStatus getAssignmentStatus() { return assignmentStatus; }
    public LocalDateTime getAssignedAt() { return assignedAt; }
    public LocalDateTime getStartedAt() { return startedAt; }
}
