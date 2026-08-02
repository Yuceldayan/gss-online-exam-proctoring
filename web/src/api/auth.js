// src/api/auth.js
import { api } from "./http";

/**
 * Kullanıcının kendi şifresini değiştirmesi.
 * Tüm roller için (STUDENT, TEACHER, ADMIN) çalışır.
 */
export function changeMyPassword(currentPassword, newPassword) {
  return api.post("/api/users/me/password", {
    currentPassword,
    newPassword,
  });
}