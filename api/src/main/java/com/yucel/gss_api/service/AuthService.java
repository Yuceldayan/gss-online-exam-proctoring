package com.yucel.gss_api.service;

import com.yucel.gss_api.dto.LoginRequest;
import com.yucel.gss_api.dto.RegisterRequest;
import com.yucel.gss_api.entity.Role;
import com.yucel.gss_api.entity.User;
import com.yucel.gss_api.exception.BadRequestException;
import com.yucel.gss_api.exception.ConflictException;
import com.yucel.gss_api.exception.NotFoundException;
import com.yucel.gss_api.repository.UserRepository;
import com.yucel.gss_api.security.JwtUtil;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtUtil jwtUtil) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    // ============================================================
    // PUBLIC REGISTER  → her zaman STUDENT açar
    // /api/auth/register
    // ============================================================
    public void register(RegisterRequest req) {
        if (req == null) throw new BadRequestException("Geçersiz istek.");
        validatePassword(req.password);

        // Public register her zaman STUDENT
        createStudent(req);
    }

    // ============================================================
    // ADMIN USER CREATION
    // /api/admin/users
    //   - STUDENT → studentNumber zorunlu, username opsiyonel (backend kopyalar)
    //   - TEACHER/ADMIN → username zorunlu (eski davranış)
    // ============================================================
    public void adminCreateUser(RegisterRequest req) {
        if (req == null) throw new BadRequestException("Geçersiz istek.");
        validatePassword(req.password);

        Role role = parseRole(req.role);

        if (role == Role.STUDENT) {
            createStudent(req);
        } else {
            createAdminOrTeacher(req, role);
        }
    }

    // ============================================================
    // LOGIN
    // /api/auth/login
    // ============================================================
    public String login(LoginRequest req) {
        if (req == null || isBlank(req.username) || isBlank(req.password)) {
            throw new BadRequestException("Kullanıcı adı ve şifre zorunludur.");
        }

        String identifier = req.username.trim();

        // STUDENT öğrenci numarasıyla login olur (username = studentNumber).
        // findByUsername yine doğrudan eşleşir çünkü kayıt sırasında
        // username = studentNumber set ediliyor.
        User user = userRepository.findByUsername(identifier)
                .orElseThrow(() -> new NotFoundException("Kullanıcı adı veya şifre hatalı."));

        if (!passwordEncoder.matches(req.password, user.getPassword())) {
            // ✅ Bilinçli olarak generic mesaj — username enumeration'ı önler.
            throw new NotFoundException("Kullanıcı adı veya şifre hatalı.");
        }

        return jwtUtil.generateToken(user.getUsername(), user.getRole().name());
    }

    // ============================================================
    // ÖZEL: STUDENT oluşturma
    // ============================================================
    private void createStudent(RegisterRequest req) {
        // studentNumber zorunlu
        if (isBlank(req.studentNumber)) {
            throw new BadRequestException("Öğrenci numarası zorunludur.");
        }

        String studentNumber = req.studentNumber.trim();

        // Format kontrolü (DTO'daki regex zaten yapıyor ama defense in depth)
        if (studentNumber.length() < 3 || studentNumber.length() > 50) {
            throw new BadRequestException("Öğrenci numarası 3-50 karakter olmalı.");
        }
        if (!studentNumber.matches("^[a-zA-Z0-9]+$")) {
            throw new BadRequestException("Öğrenci numarası sadece harf ve rakam içerebilir.");
        }

        // Unique kontrolü
        if (userRepository.existsByStudentNumber(studentNumber)) {
            throw new ConflictException("Bu öğrenci numarası zaten kayıtlı.");
        }
        // STUDENT login için username = studentNumber → o yüzden username de unique olmalı
        if (userRepository.existsByUsername(studentNumber)) {
            throw new ConflictException("Bu öğrenci numarası bir kullanıcı adıyla çakışıyor.");
        }

        String fullName = isBlank(req.fullName) ? null : req.fullName.trim();
        if (fullName != null && fullName.length() > 100) {
            throw new BadRequestException("Ad soyad en fazla 100 karakter olabilir.");
        }

        User user = new User();
        user.setUsername(studentNumber);                  // login ID = öğrenci no
        user.setStudentNumber(studentNumber);
        user.setFullName(fullName);
        user.setPassword(passwordEncoder.encode(req.password));
        user.setRole(Role.STUDENT);

        userRepository.save(user);
    }

    // ============================================================
    // ÖZEL: ADMIN/TEACHER oluşturma (mevcut davranış)
    // ============================================================
    private void createAdminOrTeacher(RegisterRequest req, Role role) {
        if (isBlank(req.username)) {
            throw new BadRequestException("Kullanıcı adı zorunludur.");
        }

        String username = req.username.trim();
        if (username.length() < 3 || username.length() > 50) {
            throw new BadRequestException("Kullanıcı adı 3-50 karakter olmalı.");
        }
        if (!username.matches("^[a-zA-Z0-9._-]+$")) {
            throw new BadRequestException("Kullanıcı adı sadece harf, rakam, '.', '_', '-' içerebilir.");
        }
        if (userRepository.existsByUsername(username)) {
            throw new ConflictException("Bu kullanıcı adı zaten kullanılıyor.");
        }

        User user = new User();
        user.setUsername(username);
        user.setPassword(passwordEncoder.encode(req.password));
        user.setRole(role);
        // studentNumber ve fullName bilinçli olarak NULL kalır
        userRepository.save(user);
    }

    // ============================================================
    // HELPERS
    // ============================================================
    private void validatePassword(String password) {
        if (password == null || password.length() < 6) {
            throw new BadRequestException("Şifre en az 6 karakter olmalı.");
        }
    }

    private Role parseRole(String raw) {
        if (raw == null || raw.isBlank()) return Role.STUDENT;
        try {
            return Role.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Geçersiz rol: " + raw + " (ADMIN/TEACHER/STUDENT)");
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}