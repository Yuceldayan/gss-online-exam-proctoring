package com.yucel.gss_api.dto;

import jakarta.validation.constraints.Size;

/**
 * Admin bir şifre sıfırlama talebini reddederken isteğe bağlı not gönderir.
 */
public class PasswordResetRejectRequest {

    @Size(max = 500, message = "Not en fazla 500 karakter olabilir")
    public String note;
}