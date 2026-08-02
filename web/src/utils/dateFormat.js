// src/utils/dateFormat.js
//
// Tarih biçimleme yardımcıları.
//
// Önceden 5+ dosyada (StudentExams, Dashboard, TeacherAssessments,
// AssignmentUploadModal, TeacherExams) `fmt` / `fmtTr` adında benzer
// fonksiyonlar kopyalanıyordu. FAZ 3 ile bu dosya tek kaynak haline geldi.

/**
 * ISO string'i Date objesine çevirir, geçersizse null döner.
 * @param {string|Date|null|undefined} iso
 * @returns {Date|null}
 */
export function safeDate(iso) {
  if (!iso) return null;
  const d = iso instanceof Date ? iso : new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Türkçe locale ile tarih + saat (varsayılan kullanım).
 * Örn: "17.05.2026 14:30"
 */
export function fmtDateTime(iso, locale = "tr-TR") {
  const d = safeDate(iso);
  if (!d) return "—";
  try {
    return d.toLocaleString(locale, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

/**
 * Sadece tarih (saat yok). Örn: "17.05.2026"
 */
export function fmtDate(iso, locale = "tr-TR") {
  const d = safeDate(iso);
  if (!d) return "—";
  try {
    return d.toLocaleDateString(locale, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    return "—";
  }
}

/**
 * Sadece saat. Örn: "14:30"
 */
export function fmtTime(iso, locale = "tr-TR") {
  const d = safeDate(iso);
  if (!d) return "—";
  try {
    return d.toLocaleTimeString(locale, {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

/**
 * Eski kodda `fmt` ve `fmtTr` adıyla geçen formatın birebir karşılığı.
 * Geçiş kolaylığı için alias.
 */
export const fmt = fmtDateTime;
export const fmtTr = fmtDateTime;

/**
 * datetime-local input formatı: "YYYY-MM-DDTHH:mm"
 * TeacherExams sınav oluştururken / düzenlerken kullanır.
 */
export function toDatetimeLocalValue(iso) {
  const d = safeDate(iso);
  if (!d) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

/**
 * datetime-local input ("YYYY-MM-DDTHH:mm") → backend "YYYY-MM-DDTHH:mm:ss"
 * Backend @JsonFormat ile bu formatı bekliyor.
 */
export function fromDatetimeLocalValue(v) {
  if (!v) return null;
  // Eğer zaten saniye varsa ekleme
  return v.length === 16 ? `${v}:00` : v;
}