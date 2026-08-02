import { api } from "../api/http";

export async function startProctoringSession(examId) {
  return api.post(`/api/proctoring/start?examId=${examId}`);
}

export async function sendProctoringEvent(payload) {
  return api.post("/api/proctoring/event", payload);
}

export async function finishProctoringSession(sessionId) {
  return api.post(`/api/proctoring/finish?sessionId=${sessionId}`);
}

// Hafta 4 Adım 2 — Continuous Webcam Proctoring
// snapshot.js içindeki useWebcamSnapshot hook'u her N saniyede bir bunu çağırır.
// Backend: ProctoringSnapshotController#analyzeSnapshot
// Beklenen body: { sessionId: Long, liveImageBase64: String }
export async function analyzeSnapshot(payload) {
  return api.post("/api/proctoring/snapshot", payload);
}