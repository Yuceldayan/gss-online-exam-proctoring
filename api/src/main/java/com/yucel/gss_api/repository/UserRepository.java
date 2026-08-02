package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.Role;
import com.yucel.gss_api.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);
    boolean existsByUsername(String username);

    Optional<User> findByStudentNumber(String studentNumber);
    boolean existsByStudentNumber(String studentNumber);

    // ✅ YENİ - Hafta 8 (profil stats için)
    long countByRole(Role role);
}