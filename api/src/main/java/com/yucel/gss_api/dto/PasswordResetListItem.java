package com.yucel.gss_api.dto;

import com.yucel.gss_api.entity.PasswordResetRequest;

import java.time.Instant;

/**
 * Admin panelinde bekleyen şifre sıfırlama talepleri için response item.
 *
 * Entity'yi doğrudan dönmemizin sebebi:
 *  - PasswordResetRequest.user lazy yüklü → JSON serializasyonda LazyInitException riski
 *  - User entity'sinde password hash var → response'a sızmasın istiyoruz
 * Bu DTO sadece UI'nin ihtiyacı olan alanları taşır.
 */
public class PasswordResetListItem {

    public Long id;
    public Long userId;
    public String username;
    public String studentNumber;   // STUDENT için dolu, diğerleri için null
    public String fullName;        // opsiyonel
    public String role;            // ADMIN / TEACHER / STUDENT
    public Instant requestedAt;

    public static PasswordResetListItem from(PasswordResetRequest req) {
        PasswordResetListItem dto = new PasswordResetListItem();
        dto.id = req.getId();
        dto.userId = req.getUser().getId();
        dto.username = req.getUser().getUsername();
        dto.studentNumber = req.getUser().getStudentNumber();
        dto.fullName = req.getUser().getFullName();
        dto.role = req.getUser().getRole().name();
        dto.requestedAt = req.getRequestedAt();
        return dto;
    }
}