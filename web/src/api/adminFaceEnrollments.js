// src/api/adminFaceEnrollments.js
import { api, authFetch } from "./http";

/**
 * Admin: yüz kayıtları listele (opsiyonel status filtresi).
 *
 * @param {"PENDING"|"APPROVED"|"REJECTED"|null} status
 * @returns {Promise<Array>} AdminFaceEnrollmentListItem[]
 */
export function listFaceEnrollments(status) {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return api.get(`/api/admin/face-enrollments${query}`);
}

/**
 * Admin: enrollment'ı onayla.
 */
export function approveEnrollment(id) {
  return api.post(`/api/admin/face-enrollments/${id}/approve`, {});
}

/**
 * Admin: enrollment'ı reddet. note zorunlu.
 */
export function rejectEnrollment(id, note) {
  return api.post(`/api/admin/face-enrollments/${id}/reject`, { note });
}

/**
 * Foto blob URL'i. <img> tag'i Authorization header yollayamadığı için
 * fetch ile alıp URL.createObjectURL ile blob URL üretiyoruz.
 *
 * authFetch helper'ı VITE_API_BASE prefix'ini ve Bearer header'ı otomatik ekler;
 * dev modunda (frontend:5173 ↔ backend:8081) ya da prod'da (aynı origin) çalışır.
 *
 * UYARI: Çağıran component unmount olurken URL.revokeObjectURL(url) çağırmalı,
 * yoksa memory leak olur.
 *
 * @param {number} enrollmentId
 * @param {"id_card"|"selfie"} kind
 * @returns {Promise<string>} blob URL (örn: "blob:http://localhost:5173/abc-123")
 */
export async function fetchPhotoBlobUrl(enrollmentId, kind) {
  const response = await authFetch(
    `/api/admin/face-enrollments/${enrollmentId}/photos/${kind}`
  );
  if (!response.ok) {
    throw new Error(`Foto yüklenemedi (HTTP ${response.status})`);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}