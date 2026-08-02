package com.yucel.gss_api.dto;

import java.util.List;

/**
 * Hafta 5 — Teacher Risk Overview response.
 *
 * Bir sınavdaki tüm öğrencilerin risk özetini içerir.
 * Frontend bunu alıp sıralanabilir tablo halinde gösterir.
 * Liste zaten server tarafında riskScore DESC sıralı gelir.
 */
public class ExamRiskOverviewResponse {

    private Long examId;
    private String examTitle;
    private int totalStudents;
    private List<StudentRiskRowDto> items;

    public ExamRiskOverviewResponse() {}

    public ExamRiskOverviewResponse(
            Long examId,
            String examTitle,
            int totalStudents,
            List<StudentRiskRowDto> items
    ) {
        this.examId = examId;
        this.examTitle = examTitle;
        this.totalStudents = totalStudents;
        this.items = items;
    }

    public Long getExamId() { return examId; }
    public void setExamId(Long examId) { this.examId = examId; }

    public String getExamTitle() { return examTitle; }
    public void setExamTitle(String examTitle) { this.examTitle = examTitle; }

    public int getTotalStudents() { return totalStudents; }
    public void setTotalStudents(int totalStudents) { this.totalStudents = totalStudents; }

    public List<StudentRiskRowDto> getItems() { return items; }
    public void setItems(List<StudentRiskRowDto> items) { this.items = items; }
}