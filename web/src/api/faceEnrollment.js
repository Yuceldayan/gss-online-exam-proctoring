// src/api/faceEnrollment.js
import { api } from "./http";

/**
 * Mevcut kullanıcının yüz kayıt durumu.
 * Hafta 3 ile cevap genişledi: status, crossMatchScore, moderationNote dahil.
 *
 * @returns {Promise<{
 *   enrolled: boolean,
 *   status: "PENDING"|"APPROVED"|"REJECTED"|null,
 *   enrolledAt: string|null,
 *   embeddingVersion: string|null,
 *   crossMatchScore: number|null,
 *   moderationNote: string|null,
 * }>}
 */
export function getFaceEnrollmentStatus() {
  return api.get("/api/me/face-enrollment");
}

/**
 * Kimlik kartı + selfie ile yüz kaydı başvurusu.
 * Sonuç PENDING durumunda admin onayına gönderilir.
 *
 * @param {string} idCardImageBase64 - "data:image/jpeg;base64,..." veya düz base64
 * @param {string} selfieImageBase64 - "data:image/jpeg;base64,..." veya düz base64
 * @returns {Promise<{ok: boolean, enrolledAt: string, message: string}>}
 */
export function uploadFaceEnrollment(idCardImageBase64, selfieImageBase64) {
  return api.post("/api/me/face-enrollment", {
    idCardImageBase64,
    selfieImageBase64,
  });
}
