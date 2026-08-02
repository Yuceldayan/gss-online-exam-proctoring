package com.yucel.gss_api.exception;

import org.springframework.http.HttpStatus;

/**
 * Tüm domain exception'larının base sınıfı.
 * HTTP status'u taşır, GlobalExceptionHandler bunu kullanır.
 */
public abstract class ApiException extends RuntimeException {

    private final HttpStatus status;

    protected ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }
}
