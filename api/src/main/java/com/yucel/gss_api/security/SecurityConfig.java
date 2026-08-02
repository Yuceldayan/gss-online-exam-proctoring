package com.yucel.gss_api.security;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Spring Security ana konfigürasyonu.
 *
 * HAFTA 2 ENROLLMENT ekleme:
 *  - GET  /api/me/face-enrollment  → STUDENT (kendi status'unu görür)
 *  - POST /api/me/face-enrollment  → STUDENT (kendi fotosunu yükler)
 *
 * HAFTA 6.2 SPRINGDOC SWAGGER ekleme:
 *  - /v3/api-docs/**, /swagger-ui/**, /swagger-ui.html → public
 *    (development/sunum için. Production'da Swagger'ı kapatmak istersen
 *     application.properties'ten springdoc.swagger-ui.enabled=false yap.)
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtFilter jwtFilter;

    public SecurityConfig(JwtFilter jwtFilter) {
        this.jwtFilter = jwtFilter;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(List.of(
                "http://localhost:*",
                "http://127.0.0.1:*"
        ));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Authorization"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf.disable())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))

                .authorizeHttpRequests(auth -> auth
                        // CORS preflight
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                        // Static / error
                        .requestMatchers("/error", "/uploads/**").permitAll()

                        // Public auth
                        .requestMatchers("/api/auth/**").permitAll()

                        // ===== Hafta 6.2 — SpringDoc OpenAPI / Swagger UI (public) =====
                        .requestMatchers(
                                "/v3/api-docs",
                                "/v3/api-docs/**",
                                "/v3/api-docs.yaml",
                                "/swagger-ui",
                                "/swagger-ui/**",
                                "/swagger-ui.html"
                        ).permitAll()

                        // Admin
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")

                        // Teacher
                        .requestMatchers("/api/teacher/**").hasAnyRole("TEACHER", "ADMIN")

                        // Student ping
                        .requestMatchers("/api/student/**").hasAnyRole("STUDENT", "ADMIN")

                        // ===== EXAMS =====
                        .requestMatchers(HttpMethod.POST, "/api/exams/*/assignments/**").hasAnyRole("TEACHER", "ADMIN")
                        .requestMatchers(HttpMethod.GET,  "/api/exams/*/assignments/**").hasAnyRole("TEACHER", "ADMIN")
                        .requestMatchers(HttpMethod.GET,  "/api/me/assigned-exams").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/exams/*/start").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.GET,  "/api/exams/*/paper").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/exams/*/submit").hasRole("STUDENT")

                        // ===== PROCTORING =====
                        .requestMatchers(HttpMethod.POST, "/api/proctoring/start").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/proctoring/event").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/proctoring/finish").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/proctoring/consent").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/proctoring/identity-check").hasRole("STUDENT")
                        // Teacher/Admin
                        .requestMatchers(HttpMethod.GET,  "/api/proctoring/exam/**").hasAnyRole("TEACHER", "ADMIN")

                        // ===== ✅ HAFTA 2 ENROLLMENT (öğrenci kendi yüz kaydını yönetir) =====
                        .requestMatchers(HttpMethod.GET,  "/api/me/face-enrollment").hasRole("STUDENT")
                        .requestMatchers(HttpMethod.POST, "/api/me/face-enrollment").hasRole("STUDENT")

                        // User profili
                        .requestMatchers("/api/users/me").authenticated()
                        // ✅ YENİ: Şifre değiştirme (tüm roller)
                        .requestMatchers(HttpMethod.POST, "/api/users/me/password").authenticated()

                        // Diğer her şey
                        .anyRequest().authenticated()
                )

                .httpBasic(b -> b.disable())
                .formLogin(f -> f.disable())
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}