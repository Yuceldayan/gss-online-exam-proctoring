package com.yucel.gss_api.entity;

import jakarta.persistence.*;

@Entity
@Table(name="users")
public class User {
    @Id
    @GeneratedValue(strategy= GenerationType.IDENTITY)
    private Long id;

    @Column(nullable=false, unique=true)
    private String username;

    @Column(nullable = false)
    private String password;

    @Enumerated(EnumType.STRING)
    @Column(nullable=false)
    private Role role;

    @Column(name = "profile_photo_url")
    private String profilePhotoUrl;

    // ✅ YENİ - Hafta 7
    // Sadece STUDENT için dolu olur; ADMIN/TEACHER için NULL.
    // DB tarafında partial unique index var (V8 migration).
    @Column(name = "student_number", unique = true)
    private String studentNumber;

    // ✅ YENİ - Hafta 7
    // "Ahmet Yılmaz" gibi görüntü adı. Unique DEĞİL — aynı isimde
    // öğrenciler olabilir, sistem onları student_number ile ayırt eder.
    @Column(name = "full_name")
    private String fullName;

    // ---------------- getters/setters ----------------

    public Long getId(){ return id; }
    public void setId(Long id){ this.id = id; }

    public String getUsername(){ return username; }
    public void setUsername(String username) { this.username = username; }

    public String getPassword(){ return password; }
    public void setPassword(String password){ this.password = password; }

    public Role getRole(){ return role; }
    public void setRole(Role role){ this.role = role; }

    public String getProfilePhotoUrl() { return profilePhotoUrl; }
    public void setProfilePhotoUrl(String profilePhotoUrl) { this.profilePhotoUrl = profilePhotoUrl; }

    // ✅ YENİ getter/setters
    public String getStudentNumber() { return studentNumber; }
    public void setStudentNumber(String studentNumber) { this.studentNumber = studentNumber; }

    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
}