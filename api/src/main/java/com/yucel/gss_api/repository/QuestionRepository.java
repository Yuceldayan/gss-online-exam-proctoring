package com.yucel.gss_api.repository;

import com.yucel.gss_api.entity.Question;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface QuestionRepository extends JpaRepository<Question, Long> {

    // ✅ Liste: öğretmenin soruları + options fetch
    @Query("""
        select distinct q
        from Question q
        left join fetch q.options o
        where q.createdBy.id = :userId
        order by q.id desc
    """)
    List<Question> findByCreatedByIdWithOptions(@Param("userId") Long userId);

    List<Question> findByCreatedById(Long userId);

    // ✅ HAFTA 8 — UserStatsService için: öğretmenin kendi soru sayısı
    long countByCreatedBy_Id(Long userId);

    // ✅ Detay: tek soru + options fetch
    @Query("""
        select distinct q
        from Question q
        left join fetch q.options o
        where q.id = :id
    """)
    Optional<Question> findByIdWithOptions(@Param("id") Long id);

    // ✅ PAPER için: id listesi -> options ile tek seferde çek
    @Query("""
        select distinct q
        from Question q
        left join fetch q.options o
        where q.id in :ids
    """)
    List<Question> findByIdInWithOptions(@Param("ids") List<Long> ids);
}