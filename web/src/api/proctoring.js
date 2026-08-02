import { api } from "./http";

/**
 * Sınavın tüm proctoring event'lerini döner.
 * Backend: GET /api/proctoring/exam/{examId}/events
 */
export async function getProctoringEventsByExam(examId) {
  return api.get(`/api/proctoring/exam/${examId}/events`);
}

/**
 * Hafta 5.1 — Risk Overview (panel ana endpoint).
 */
export async function getProctoringRiskOverview(examId) {
  return api.get(`/api/proctoring/exam/${examId}/risk-overview`);
}

/**
 * ✅ Hafta 5.3 — Tek öğrenci drill-down (drawer için).
 * Bir sınavdaki tek bir öğrencinin tüm event'lerini döner.
 */
export async function getProctoringEventsByExamAndStudent(examId, studentId) {
  return api.get(`/api/proctoring/exam/${examId}/student/${studentId}/events`);
}