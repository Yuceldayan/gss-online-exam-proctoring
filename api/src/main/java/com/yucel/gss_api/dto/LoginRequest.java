package com.yucel.gss_api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class LoginRequest {

    @NotBlank(message = "Kullanıcı adı zorunlu")
    @Size(max = 50, message = "Kullanıcı adı çok uzun")
    public String username;

    @NotBlank(message = "Şifre zorunlu")
    @Size(min = 1, max = 200, message = "Geçersiz şifre")
    public String password;
}
