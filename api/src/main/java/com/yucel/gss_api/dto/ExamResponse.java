package com.yucel.gss_api.dto;

import java.time.LocalDateTime;

public class ExamResponse {
    public Long id;
    public String title;
    public String description;
    public int durationMinutes;
    public LocalDateTime startAt;
    public LocalDateTime endAt;
    public String status;
    public Long createdById;
}
