package com.yucel.gss_api.security;

import com.yucel.gss_api.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;

    public JwtFilter(JwtUtil jwtUtil, UserRepository userRepository) {
        this.jwtUtil = jwtUtil;
        this.userRepository = userRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {

        // 1) Eğer zaten authentication set edilmişse tekrar uğraşma
        if (SecurityContextHolder.getContext().getAuthentication() != null) {
            filterChain.doFilter(request, response);
            return;
        }

        // 2) Authorization header'ını al
        String header = request.getHeader("Authorization");

        // 3) Token yoksa devam et (public endpointler çalışsın)
        if (header == null || !header.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        // 4) "Bearer " sonrası token kısmını al
        String token = header.substring(7);

        try {
            // 5) En kritik kısım: Token geçerli mi? (imza + expiration)
            if (!jwtUtil.validateToken(token)) {
                filterChain.doFilter(request, response);
                return;
            }

            // 6) Token içinden username ve role çek
            String username = jwtUtil.extractUsername(token);
            String role = jwtUtil.extractRole(token);

            // 7) Güvenlik: token içi boşsa bırak
            if (username == null || username.isBlank() || role == null || role.isBlank()) {
                filterChain.doFilter(request, response);
                return;
            }

            // 8) Ek güvenlik: Bu kullanıcı DB’de var mı?
            // (istersen ileride kaldırırız ama şu an güvenli)
            if (userRepository.findByUsername(username).isEmpty()) {
                filterChain.doFilter(request, response);
                return;
            }

            // 9) Authority: hasRole("TEACHER") -> "ROLE_TEACHER" ister
            var authorities = List.of(new SimpleGrantedAuthority("ROLE_" + role));

            // 10) Authentication objesi oluştur
            var auth = new UsernamePasswordAuthenticationToken(
                    username,      // principal (kim login)
                    null,          // credentials (şifre yok)
                    authorities    // roller
            );

            // 11) SecurityContext'e koy -> controller artık username'i görebilir
            SecurityContextHolder.getContext().setAuthentication(auth);

        } catch (Exception e) {
            // 12) Herhangi bir sorun olursa temizle
            SecurityContextHolder.clearContext();
        }

        // 13) zinciri devam ettir
        filterChain.doFilter(request, response);
    }
}
