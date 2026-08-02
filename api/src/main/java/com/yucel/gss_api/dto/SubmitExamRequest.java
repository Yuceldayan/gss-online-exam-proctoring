package com.yucel.gss_api.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record SubmitExamRequest(
        @NotEmpty List<AnswerDto> answers
) {
    public record AnswerDto(
            @NotNull Long questionId,
            @NotNull Long optionId
    ) {}
}
