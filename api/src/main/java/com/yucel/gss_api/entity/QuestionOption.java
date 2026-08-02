package com.yucel.gss_api.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

/*
  QuestionOption = Şık tablosu.
  Örnek:
  - A) 10
  - B) 12
  - C) 15
  - D) 20a

  correct = true olan şık, doğru cevaptır.
*/
@Entity
@Table(name = "question_options")
public class QuestionOption {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /*
      label:
      - Şık etiketi (A, B, C, D, E)
    */
    @Column(nullable = false, length = 1)
    private String label;

    /*
      text:
      - Şık metni
    */
    @Column(nullable = false)
    private String text;

    /*
      correct:
      - Bu şık doğru mu?
    */
    @Column(name = "is_correct", nullable = false)
    private boolean correct = false;

    /*
      question:
      - Bu şık hangi soruya ait?

      @JsonIgnore:
      - JSON serialize sırasında sonsuz döngüyü engeller
        Question -> options -> question -> options
    */
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "question_id", nullable = false)
    private Question question;

    // ---------------- CONSTRUCTORS ----------------

    public QuestionOption() {
        // JPA için boş constructor
    }

    public QuestionOption(String label, String text, boolean correct) {
        this.label = label;
        this.text = text;
        this.correct = correct;
    }

    // ---------------- GETTER / SETTER ----------------

    public Long getId() {
        return id;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public String getText() {
        return text;
    }

    public void setText(String text) {
        this.text = text;
    }

    // ✅ Jackson & JavaBean standard
    public boolean isCorrect() {
        return correct;
    }

    // ✅ geriye dönük uyum
    public boolean getCorrect() {
        return correct;
    }

    public void setCorrect(boolean correct) {
        this.correct = correct;
    }

    public Question getQuestion() {
        return question;
    }

    public void setQuestion(Question question) {
        this.question = question;
    }
}
