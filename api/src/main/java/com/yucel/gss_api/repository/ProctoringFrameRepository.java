package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.ProctoringFrame;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProctoringFrameRepository extends JpaRepository<ProctoringFrame, Long> {

    List<ProctoringFrame> findBySessionIdOrderByCapturedAtDesc(Long sessionId);
}