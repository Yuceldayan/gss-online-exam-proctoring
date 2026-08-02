package com.yucel.gss_api.dto;

public record SubmitExamResponse(
        int score,
        int totalQuestions,
        int correctCount
) {}
