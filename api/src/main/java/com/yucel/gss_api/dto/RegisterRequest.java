package com.yucel.gss_api.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Kullanıcı oluşturma DTO'su.
 *
 * Hangi alanlar zorunlu, hangi endpoint'e göre değişir:
 *
 * /api/auth/register (PUBLIC):
 *   - Her zaman STUDENT açar.
 *   - studentNumber ZORUNLU.
 *   - fullName opsiyonel.
 *   - username VERİLMEZ (backend otomatik studentNumber'ı kopyalar).
 *   - role IGNORE (her zaman STUDENT).
 *
 * /api/admin/users (ADMIN):
 *   - role = STUDENT → studentNumber zorunlu, fullName opsiyonel,
 *                      username otomatik studentNumber olur.
 *   - role = TEACHER/ADMIN → username zorunlu (eski davranış aynı),
 *                            studentNumber/fullName göz ardı edilir.
 *
 * Bütün validasyon AuthService içinde role-bazlı yapılır.
 * Bu DTO sadece "format" sınırlarını uygular (regex/uzunluk).
 */
public class RegisterRequest {

    // ADMIN/TEACHER için zorunlu. STUDENT için boş bırakılabilir
    // (backend studentNumber'ı kopyalayacak).
    @Size(max = 50, message = "Kullanıcı adı çok uzun")
    @Pattern(
        regexp = "^$|^[a-zA-Z0-9._-]+$",
        message = "Kullanıcı adı sadece harf, rakam, '.', '_', '-' içerebilir"
    )
    public String username;

    @Size(min = 6, max = 200, message = "Şifre en az 6 karakter olmalı")
    public String password;

    /**
     * ⚠️ Public /api/auth/register'da bu alan IGNORE edilir (her zaman STUDENT).
     * Sadece /api/admin/users (adminCreateUser) bu alanı dikkate alır.
     */
    public String role;

    // ✅ YENİ - Hafta 7
    // STUDENT için zorunlu (AuthService kontrol eder).
    // ADMIN/TEACHER için backend null'lar.
    @Size(max = 50, message = "Öğrenci numarası en fazla 50 karakter olabilir")
    @Pattern(
        regexp = "^$|^[a-zA-Z0-9]+$",
        message = "Öğrenci numarası sadece harf ve rakam içerebilir"
    )
    public String studentNumber;

    // ✅ YENİ - Hafta 7
    // Opsiyonel görüntü adı. STUDENT için "Ahmet Yılmaz".
    @Size(max = 100, message = "Ad soyad en fazla 100 karakter olabilir")
    public String fullName;
}