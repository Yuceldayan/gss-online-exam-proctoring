// src/api/examAssignments.js
import { api } from "./http";

// ==========================
// TEACHER / ADMIN
// ==========================

// CSV upload (assign students)
export async function uploadAssignmentsCsv(examId, file) {
  const fd = new FormData();
  fd.append("file", file);
  return api.post(`/api/exams/${examId}/assignments/upload`, fd);
}

// List assignments for an exam
export async function fetchExamAssignments(examId) {
  return api.get(`/api/exams/${examId}/assignments`);
}

// ==========================
// STUDENT
// ==========================

// My assigned exams
export async function fetchMyAssignedExams() {
  return api.get(`/api/me/assigned-exams`);
}

// Start exam
export async function startExam(examId) {
  return api.post(`/api/exams/${examId}/start`, {});
}

// Paper (questions + options)
export async function getExamPaper(examId) {
  return api.get(`/api/exams/${examId}/paper`);
}

// Submit exam
// answers = [{ questionId, optionId }]
export async function submitExam(examId, answers) {
  return api.post(`/api/exams/${examId}/submit`, { answers });
}
