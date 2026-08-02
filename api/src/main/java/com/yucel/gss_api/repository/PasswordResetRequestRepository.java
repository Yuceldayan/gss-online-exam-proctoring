package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.PasswordResetRequest;
import com.yucel.gss_api.entity.PasswordResetStatus;
import com.yucel.gss_api.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PasswordResetRequestRepository
        extends JpaRepository<PasswordResetRequest, Long> {

    /**
     * Status'a göre bekleyen talepleri listele.
     *
     * ✅ HAFTA 8 FIX (JOIN FETCH):
     * Önceki halinde Spring Data JPA derived query (`findByStatus...`) kullanılıyordu.
     * Bu sorgu PasswordResetRequest döndürüyor ama `pr.user` lazy proxy olarak kalıyordu.
     * Controller bu listeyi Jackson'a verirken `getUser().getUsername()` çağırınca
     * transaction kapanmış oluyordu → "could not initialize proxy [User#19] - no session".
     *
     * ÇÖZÜM: @Query + JOIN FETCH ile User'ı aynı SQL içinde yükle.
     * Result entity dönerken `user` field'ı zaten dolu, lazy load tetiklenmez,
     * Jackson sorunsuz serialize eder.
     *
     * BONUS: N+1 query problemi de önlenmiş olur (her PasswordResetRequest için
     * ayrı User SELECT'i atılmaz).
     */
    @Query("""
            SELECT pr
              FROM PasswordResetRequest pr
              JOIN FETCH pr.user
             WHERE pr.status = :status
             ORDER BY pr.requestedAt DESC
            """)
    List<PasswordResetRequest> findByStatusOrderByRequestedAtDesc(
            @Param("status") PasswordResetStatus status);

    Optional<PasswordResetRequest> findFirstByUserAndStatusOrderByRequestedAtDesc(
            User user, PasswordResetStatus status);

    List<PasswordResetRequest> findByUserOrderByRequestedAtDesc(User user);

    // Admin profil stats için
    long countByStatus(PasswordResetStatus status);
}