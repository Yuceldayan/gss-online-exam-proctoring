// src/utils/examHelpers.js
//
// Atanmış sınav (AssignedExamResponse) listesinin frontend tarafındaki
// ortak işlemleri: alan picker'ları, kategorizasyon (upcoming/active/past),
// action mode hesaplama.
//
// Önceden Dashboard.jsx ve StudentExams.jsx neredeyse birebir aynı
// fonksiyonları çoğaltıyordu. FAZ 3 ile bu dosya tek kaynak haline geldi.

import { safeDate } from "./dateFormat";

// ─────────────────────────────────────────────────────────────────────────────
// PICKERS — backend response shape değişse bile sayfaları kırmamak için
// defensive null-coalescing chain. AssignedExamResponse DTO'sundaki ana alanlar
// + eski iç içe shape'lere fallback.
// ─────────────────────────────────────────────────────────────────────────────

export function pickExamId(x) {
  return x?.examId ?? x?.id ?? x?.exam?.id ?? null;
}

export function pickTitle(x) {
  return x?.title ?? x?.examTitle ?? x?.exam?.title ?? "—";
}

export function pickStartAt(x) {
  return x?.startAt ?? x?.examStartAt ?? x?.exam?.startAt ?? null;
}

export function pickEndAt(x) {
  return x?.endAt ?? x?.examEndAt ?? x?.exam?.endAt ?? null;
}

export function pickExamStatus(x) {
  return x?.examStatus ?? x?.exam?.status ?? null;
}

export function pickAssignmentStatus(x) {
  return (
    x?.assignmentStatus ??
    x?.assignment?.status ??
    x?.status ??
    "ASSIGNED"
  );
}

export function pickDuration(x) {
  return (
    x?.durationMinutes ??
    x?.examDurationMinutes ??
    x?.exam?.durationMinutes ??
    null
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// NORMALIZER — bir assigned exam item'ını flat shape'e çevirir.
// Render kodunun pick* çağırmadan doğrudan field okumasını sağlar.
// ─────────────────────────────────────────────────────────────────────────────
export function normalizeAssignedExam(raw) {
  return {
    ...raw,
    examId:           pickExamId(raw),
    title:            pickTitle(raw),
    startAt:          pickStartAt(raw),
    endAt:            pickEndAt(raw),
    examStatus:       pickExamStatus(raw),
    assignmentStatus: pickAssignmentStatus(raw),
    durationMinutes:  pickDuration(raw),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// ACTION MODE — bir assignment status'una göre "ne yapılır" mantığı.
//   START   → /lobby'ye git (ilk giriş)
//   RESUME  → /exam/:id'ye git (zaten başlamış)
//   DONE    → buton disabled (submitted / expired)
// ─────────────────────────────────────────────────────────────────────────────
export function getActionMode(statusRaw) {
  const s = String(statusRaw || "").toUpperCase();
  if (s === "SUBMITTED") return { mode: "DONE",   disabled: true,  key: "submitted" };
  if (s === "EXPIRED")   return { mode: "DONE",   disabled: true,  key: "expired"   };
  if (s === "STARTED")   return { mode: "RESUME", disabled: false, key: "resume"    };
  return                        { mode: "START",  disabled: false, key: "enter"     };
}

// ─────────────────────────────────────────────────────────────────────────────
// CATEGORIZATION — assigned exam listesini upcoming / active / past'a böler.
//
// Kurallar (öncelik sırasına göre):
//   1. assignmentStatus SUBMITTED veya EXPIRED  → past
//   2. examStatus CLOSED veya now > endAt        → past
//   3. now < startAt                              → upcoming
//   4. startAt ≤ now ≤ endAt VE PUBLISHED        → active
//   5. diğer (DRAFT vs.)                         → past
//
// Sıralama: upcoming asc, active asc, past desc (son tamamlanan üstte).
// ─────────────────────────────────────────────────────────────────────────────
export function categorizeAssignedExams(list, now = new Date()) {
  const upcoming = [];
  const active = [];
  const past = [];

  for (const raw of list || []) {
    const x = normalizeAssignedExam(raw);
    const s = safeDate(x.startAt);
    const e = safeDate(x.endAt);

    // Geçerli tarih yoksa past'a koy (defansif)
    if (!x.examId || !s || !e) {
      past.push(x);
      continue;
    }

    const examStatus = String(x.examStatus || "").toUpperCase();
    const asStatus   = String(x.assignmentStatus || "ASSIGNED").toUpperCase();

    if (asStatus === "SUBMITTED" || asStatus === "EXPIRED") {
      past.push(x);
    } else if (examStatus === "CLOSED" || now > e) {
      past.push(x);
    } else if (now < s) {
      upcoming.push(x);
    } else if (now >= s && now <= e && examStatus === "PUBLISHED") {
      active.push(x);
    } else {
      past.push(x);
    }
  }

  upcoming.sort((a, b) => safeDate(a.startAt) - safeDate(b.startAt));
  active.sort((a, b) => safeDate(a.startAt) - safeDate(b.startAt));
  past.sort((a, b) => safeDate(b.endAt) - safeDate(a.endAt));

  return { upcoming, active, past };
}