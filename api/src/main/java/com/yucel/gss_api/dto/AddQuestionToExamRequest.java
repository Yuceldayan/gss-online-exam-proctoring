package com.yucel.gss_api.dto;

/*
  AddQuestionToExamRequest:
  - Teacher sınava soru eklemek için frontend'den body olarak bunu gönderir.

  Örnek JSON:
  {
    "questionId": 12,
    "points": 5,
    "orderIndex": 1
  }
*/
public class AddQuestionToExamRequest {

    private Long questionId;
    private int points;
    private int orderIndex;

    public Long getQuestionId() { return questionId; }
    public void setQuestionId(Long questionId) { this.questionId = questionId; }

    public int getPoints() { return points; }
    public void setPoints(int points) { this.points = points; }

    public int getOrderIndex() { return orderIndex; }
    public void setOrderIndex(int orderIndex) { this.orderIndex = orderIndex; }
}
