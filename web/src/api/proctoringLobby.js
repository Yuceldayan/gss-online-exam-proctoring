// src/api/proctoringLobby.js
import { api } from "./http";

/**
 * KVKK rıza kaydı (Hafta 2)
 * POST /api/proctoring/consent
 */
export function recordConsent(examId, consentTextVersion) {
  return api.post("/api/proctoring/consent", {
    examId: Number(examId),
    consentTextVersion,
  });
}

/**
 * Kimlik doğrulama (yüz tanıma) - Hafta 2 stub
 * POST /api/proctoring/identity-check
 *
 * @param {number} examId
 * @param {string} imageBase64 - "data:image/jpeg;base64,..." veya düz base64
 * @returns {Promise<{match: boolean, score: number, threshold: number, reason: string|null, stub: boolean}>}
 */
export function identityCheck(examId, imageBase64) {
  return api.post("/api/proctoring/identity-check", {
    examId: Number(examId),
    imageBase64,
  });
}
