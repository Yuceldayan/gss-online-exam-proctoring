import { api } from "./http";

// öğretmenin sınav sonuçlarını getirir
export async function getExamResults(examId) {
  return api.get(`/api/teacher/exams/${examId}/results`);
}