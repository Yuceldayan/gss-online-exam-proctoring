package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.FaceEnrollment;
import com.yucel.gss_api.entity.FaceEnrollmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FaceEnrollmentRepository extends JpaRepository<FaceEnrollment, Long> {

    Optional<FaceEnrollment> findByUserId(Long userId);

    boolean existsByUserId(Long userId);

    /** Admin paneli — status'a göre filtreli liste (yeni eklenen ilk önce) */
    List<FaceEnrollment> findAllByStatusOrderByEnrolledAtDesc(FaceEnrollmentStatus status);

    /** Admin paneli — tüm kayıtlar (yeni eklenen ilk önce) */
    List<FaceEnrollment> findAllByOrderByEnrolledAtDesc();

    // ✅ HAFTA 8 — AdminStats için: status'a göre sayı (örn. pending sayısı)
    long countByStatus(FaceEnrollmentStatus status);
}