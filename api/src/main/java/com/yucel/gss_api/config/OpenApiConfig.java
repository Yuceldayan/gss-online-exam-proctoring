package com.yucel.gss_api.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeIn;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Contact;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.info.License;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.annotations.servers.Server;
import org.springframework.context.annotation.Configuration;

/**
 * Hafta 6 Adım 6.2 — SpringDoc OpenAPI yapılandırması.
 *
 * Bu sınıf @Bean üretmez; tüm yapılandırma annotation'larla yapılır:
 *  - @OpenAPIDefinition : Swagger UI üst bandı (proje adı, sürüm, lisans, server liste)
 *  - @SecurityScheme    : JWT Bearer auth tanımı. Controller'lar
 *                         @SecurityRequirement(name = "bearerAuth") ile bunu kullanır.
 *
 * Erişim:
 *  - Swagger UI    : http://localhost:8081/swagger-ui.html
 *  - OpenAPI JSON  : http://localhost:8081/v3/api-docs
 *  - OpenAPI YAML  : http://localhost:8081/v3/api-docs.yaml
 *
 * Swagger UI'ın sağ üstündeki "Authorize" butonuna tıklayıp /api/auth/login
 * response'undaki accessToken'ı yapıştırınca tüm korumalı endpoint'leri buradan
 * deneyebilirsin — sunum sırasında jüriye canlı API gezisi için ideal.
 */
@Configuration
@OpenAPIDefinition(
        info = @Info(
                title = "GSS — Güvenli Sınav Sistemi API",
                version = "1.0.0",
                description = """
                        Anti-cheating proctoring platformu backend API'si.
                        
                        Roller: ADMIN, TEACHER, STUDENT. Çoğu endpoint JWT ile korumalı —
                        sağ üstteki "Authorize" butonuna /api/auth/login response'undaki
                        accessToken'ı yapıştırarak buradan deneyebilirsin.
                        
                        Mimari notlar:
                        - Severity hesabı server-side (ProctoringSeverity); client manipüle edemez.
                        - Event type whitelist (ProctoringEventType.ALLOWED); bilinmeyen tipler 403.
                        - Yüz tanıma + telefon tespiti ayrı Python mikroservisi (port 8000).
                        - 3 fullscreen ihlali → otomatik terminate (MAX_FS_VIOLATIONS=3).
                        """,
                contact = @Contact(
                        name = "GSS Bitirme Projesi",
                        email = "yucel@example.com"
                ),
                license = @License(name = "Akademik kullanım", url = "https://example.com")
        ),
        servers = {
                @Server(url = "http://localhost:8081", description = "Lokal geliştirme")
        }
)
@SecurityScheme(
        name = "bearerAuth",
        description = "JWT Bearer token. /api/auth/login response'undaki accessToken alanını yapıştır.",
        type = SecuritySchemeType.HTTP,
        scheme = "bearer",
        bearerFormat = "JWT",
        in = SecuritySchemeIn.HEADER
)
public class OpenApiConfig {
    // Annotation-driven; gövde boş.
}