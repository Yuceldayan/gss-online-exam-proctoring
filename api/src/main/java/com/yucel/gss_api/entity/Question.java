package com.yucel.gss_api.entity;

/*
  import'lar:
  - jakarta.persistence.* : JPA / Hibernate annotation'ları (@Entity, @Id, @ManyToOne...)
  - java.time.LocalDateTime : createdAt gibi tarih-saat tutmak için
  - java.util.* : List ve ArrayList (şıklar listesi için)
  - com.fasterxml.jackson.annotation.JsonIgnore : JSON serialize ederken alanı yok saymak için
*/
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/*
  @Entity:
  - Bu sınıf veritabanında bir tabloya karşılık gelir.

  @Table(name="questions"):
  - PostgreSQL'de tablo adı: questions
*/
@Entity
@Table(name = "questions")
public class Question {

    /*
      @Id:
      - primary key
    */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /*
      content:
      - Soru metni
    */
    @Column(columnDefinition = "TEXT", nullable = false)
    private String content;

    /*
      codeBlock:
      - Soruya eklenebilecek kod (Java, C++, SQL vs.)
      - Opsiyonel
    */
    @Column(name = "code_block", columnDefinition = "TEXT")
    private String codeBlock;

    /*
      imageUrl:
      - Upload edilen görselin path / url bilgisi
      - Opsiyonel
    */
    @Column(name = "image_url")
    private String imageUrl;

    /*
      createdBy:
      - Soruyu oluşturan öğretmen (User)
      - LAZY + JsonIgnore → serialization hatası olmaz
    */
    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_user_id", nullable = false)
    private User createdBy;

    /*
      createdAt:
      - Oluşturulma zamanı
    */
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    /*
      options:
      - A, B, C, D, E şıkları
    */
    @OneToMany(
            mappedBy = "question",
            cascade = CascadeType.ALL,
            orphanRemoval = true,
            fetch = FetchType.LAZY
    )
    @OrderBy("label ASC") // ✅ A-B-C-D-E sıralı gelsin
    private List<QuestionOption> options = new ArrayList<>();

    // ---------------- CONSTRUCTORS ----------------

    // JPA için boş constructor
    public Question() {
    }

    // Pratik constructor
    public Question(String content, User createdBy) {
        this.content = content;
        this.createdBy = createdBy;
        this.createdAt = LocalDateTime.now();
    }

    // ---------------- HELPER METHODS ----------------

    public void addOption(QuestionOption option) {
        options.add(option);
        option.setQuestion(this);
    }

    public void removeOption(QuestionOption option) {
        options.remove(option);
        option.setQuestion(null);
    }

    // ---------------- GETTER / SETTER ----------------

    public Long getId() {
        return id;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public String getCodeBlock() {
        return codeBlock;
    }

    public void setCodeBlock(String codeBlock) {
        this.codeBlock = codeBlock;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(User createdBy) {
        this.createdBy = createdBy;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public List<QuestionOption> getOptions() {
        return options;
    }

    public void setOptions(List<QuestionOption> options) {
        this.options = options;
    }
}
