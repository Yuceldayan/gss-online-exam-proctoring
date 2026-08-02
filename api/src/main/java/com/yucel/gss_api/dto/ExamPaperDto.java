package com.yucel.gss_api.dto;

import java.time.LocalDateTime;
import java.util.List;

public record ExamPaperDto(
        Long examId,
        String title,
        int durationMinutes,
        LocalDateTime startedAt,
        LocalDateTime examEndAt, // ✅ sınavın asıl bitiş zamanı (öğrenci geç girince doğru süre için)
        List<QuestionDto> questions
) {
    public record QuestionDto(
            Long questionId,
            String text,
            String codeBlock,    // ✅ YENİ — opsiyonel kod bloğu (öğrenciye görünür)
            String imageUrl,     // ✅ YENİ — opsiyonel görsel yolu (öğrenciye görünür)
            List<OptionDto> options
    ) {}

    public record OptionDto(
            Long optionId,
            String text
    ) {}
}