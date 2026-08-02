package com.yucel.gss_api.dto;

import com.yucel.gss_api.entity.ExamAssignmentStatus;

import java.time.LocalDateTime;

public class AssignmentListItemResponse {
    private Long assignmentId;
    private Long studentId;
    private String username;
    private ExamAssignmentStatus status;
    private LocalDateTime assignedAt;
    private LocalDateTime startedAt;
    private LocalDateTime submittedAt;

    public AssignmentListItemResponse(Long assignmentId, Long studentId, String username,
                                      ExamAssignmentStatus status,
                                      LocalDateTime assignedAt,
                                      LocalDateTime startedAt,
                                      LocalDateTime submittedAt) {
        this.assignmentId = assignmentId;
        this.studentId = studentId;
        this.username = username;
        this.status = status;
        this.assignedAt = assignedAt;
        this.startedAt = startedAt;
        this.submittedAt = submittedAt;
    }

    public Long getAssignmentId() { return assignmentId; }
    public Long getStudentId() { return studentId; }
    public String getUsername() { return username; }
    public ExamAssignmentStatus getStatus() { return status; }
    public LocalDateTime getAssignedAt() { return assignedAt; }
    public LocalDateTime getStartedAt() { return startedAt; }
    public LocalDateTime getSubmittedAt() { return submittedAt; }
}
