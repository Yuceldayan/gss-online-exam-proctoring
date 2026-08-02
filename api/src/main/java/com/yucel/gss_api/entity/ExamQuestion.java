package com.yucel.gss_api.entity;

import jakarta.persistence.*;

@Entity 
@Table(
    name="exam_questions",
    uniqueConstraints={
       @UniqueConstraint(columnNames = {"exam_id", "question_id"})
    }
)

public class ExamQuestion{
    @Id
    @GeneratedValue(strategy= GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "exam_id", nullable = false)
    private Exam exam;

     @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "question_id", nullable = false)
    private Question question;

    @Column(nullable=false)
    private int points=1;

    @Column(name="order_index",nullable=false)
    private int orderIndex=1;

    public ExamQuestion() {}

  public ExamQuestion(Exam exam, Question question, int points, int orderIndex) {
    this.exam = exam;
    this.question = question;
    this.points = points;
    this.orderIndex = orderIndex;
}


   // getter setter
   
   public Long getId() { return id; }

    public Exam getExam() { return exam; }
    public void setExam(Exam exam) { this.exam = exam; }

    public Question getQuestion() { return question; }
    public void setQuestion(Question question) { this.question = question; }

    public int getPoints() { return points; }
    public void setPoints(int points) { this.points = points; }

    public int getOrderIndex() { return orderIndex; }
    public void setOrderIndex(int orderIndex) { this.orderIndex = orderIndex; }



}