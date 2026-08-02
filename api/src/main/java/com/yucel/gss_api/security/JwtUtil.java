package com.yucel.gss_api.security;

/*
  ============================
  JWT UTIL NE İŞE YARAR?
  ============================
  - Token üretir (generateToken)
  - Token doğrular (validateToken)
  - Token içinden bilgi çeker:
      - username (extractUsername)
      - role (extractRole)

  Bu sınıf "JWT ile ilgili her şey" demek.
*/

import io.jsonwebtoken.Claims;              // JWT içindeki "body/payload" alanlarını temsil eder
import io.jsonwebtoken.Jwts;                // JWT parse/oluşturma ana sınıfı
import io.jsonwebtoken.security.Keys;       // SecretKey üretmek için yardımcı
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Component
public class JwtUtil {

    /*
      application.properties'ten okunur:
      app.jwt.secret=....
      app.jwt.expiration=....
    */
    @Value("${app.jwt.secret}")
    private String secret;

    @Value("${app.jwt.expiration}")
    private long expirationMs;

    /*
      SecretKey:
      - HS256 imzalama için anahtar.
      - secret string -> byte[] -> key
    */
    private SecretKey key;

    /*
      @PostConstruct:
      - Spring bu bean'i oluşturduktan sonra bir kez çalışır.
      - Burada key'i bir kere üretip hazırlarız.
    */
    @jakarta.annotation.PostConstruct
    public void init() {
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        this.key = Keys.hmacShaKeyFor(keyBytes);
    }

    /*
      ============================
      TOKEN ÜRETME
      ============================
      username: token'ın subject'i
      role: token içine claim olarak koyacağız ("role": "TEACHER")
    */
    public String generateToken(String username, String role) {
        Date now = new Date();                          // şu an
        Date exp = new Date(now.getTime() + expirationMs); // şimdi + expiration

        return Jwts.builder()
                .setSubject(username)                   // sub = username
                .claim("role", role)                    // role = "TEACHER"/"ADMIN"/"STUDENT"
                .setIssuedAt(now)                       // iat
                .setExpiration(exp)                     // exp
                .signWith(key)                          // imza (HS256)
                .compact();                             // string token'a çevir
    }

    /*
      ============================
      TOKEN DOĞRULAMA (EN KRİTİK)
      ============================
      - imza doğru mu?
      - token süresi dolmuş mu?
      Parse başarılıysa token geçerlidir.
    */
    public boolean validateToken(String token) {
        try {
            Jwts.parserBuilder()
                    .setSigningKey(key)     // imzayı bu key ile doğrula
                    .build()
                    .parseClaimsJws(token); // doğrulama + exp kontrol
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /*
      Token içinden Claims (payload) çekme helper
    */
    private Claims getClaims(String token) {
        return Jwts.parserBuilder()
                .setSigningKey(key)
                .build()
                .parseClaimsJws(token)
                .getBody();
    }

    /*
      ============================
      USERNAME ÇEKME
      ============================
      - JWT standardında subject (sub) alanını kullanıyoruz
    */
    public String extractUsername(String token) {
        return getClaims(token).getSubject();
    }

    /*
      ============================
      ROLE ÇEKME
      ============================
      - Biz role'ü claim olarak "role" anahtarı ile koyduk.
      - O yüzden burada da "role" okuyoruz.
    */
    public String extractRole(String token) {
        return getClaims(token).get("role", String.class);
    }
}
