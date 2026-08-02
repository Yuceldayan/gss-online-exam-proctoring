package com.yucel.gss_api.entity;

import jakarta.persistence.*;

@Entity
@Table(
        name = "exam_answers",
        uniqueConstraints = {
                @UniqueConstraint(columnNames = {"exam_assignment_id", "question_id"})
        }
)
public class ExamAnswer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Hangi attempt/assignment?
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "exam_assignment_id", nullable = false)
    private ExamAssignment examAssignment;

    // Hangi soru?
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private Question question;

    // Seçilen şık
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "selected_option_id", nullable = false)
    private QuestionOption selectedOption;

    public ExamAnswer() {}

    public ExamAnswer(ExamAssignment examAssignment, Question question, QuestionOption selectedOption) {
        this.examAssignment = examAssignment;
        this.question = question;
        this.selectedOption = selectedOption;
    }

    public Long getId() { return id; }
    public ExamAssignment getExamAssignment() { return examAssignment; }
    public Question getQuestion() { return question; }
    public QuestionOption getSelectedOption() { return selectedOption; }

    public void setExamAssignment(ExamAssignment examAssignment) { this.examAssignment = examAssignment; }
    public void setQuestion(Question question) { this.question = question; }
    public void setSelectedOption(QuestionOption selectedOption) { this.selectedOption = selectedOption; }
}
