package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.ProctoringConsent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ProctoringConsentRepository extends JpaRepository<ProctoringConsent, Long> {

    Optional<ProctoringConsent> findByUserIdAndExamId(Long userId, Long examId);

    boolean existsByUserIdAndExamId(Long userId, Long examId);
}