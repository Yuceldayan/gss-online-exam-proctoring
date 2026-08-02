/**
 * ProctoringOverlay.jsx — Sınav sayfasındaki gözetim katmanı
 *
 * ExamPage içinde kullanılır. Webcam önizleme + uyarı gösterimi.
 *
 * Kullanım:
 *   <ProctoringOverlay
 *     examId={exam.id}
 *     sessionId={proctoringSessionId}
 *     enabled={examStarted && consentGiven}
 *   />
 */

import React from "react";
import { useProctoring } from "./useProctoring";

// Severity'ye göre uyarı renkleri
const SEVERITY_STYLES = {
  1: { bg: "#FEF3C7", border: "#F59E0B", text: "#92400E" },  // sarı — düşük
  2: { bg: "#FEF3C7", border: "#F59E0B", text: "#92400E" },  // sarı — düşük
  3: { bg: "#FED7AA", border: "#EA580C", text: "#9A3412" },  // turuncu — orta
  4: { bg: "#FECACA", border: "#EF4444", text: "#991B1B" },  // kırmızı — yüksek
  5: { bg: "#FCA5A5", border: "#DC2626", text: "#7F1D1D" },  // koyu kırmızı — kritik
};

function WarningBanner({ warning }) {
  const style = SEVERITY_STYLES[warning.severity] || SEVERITY_STYLES[3];
  return (
    <div
      style={{
        padding: "8px 16px",
        marginBottom: 6,
        borderRadius: 8,
        border: `2px solid ${style.border}`,
        backgroundColor: style.bg,
        color: style.text,
        fontSize: 14,
        fontWeight: 500,
        display: "flex",
        alignItems: "center",
        gap: 8,
        animation: "shake 0.4s ease-in-out",
      }}
    >
      <span style={{ fontSize: 18 }}>
        {warning.severity >= 4 ? "🚨" : warning.severity >= 3 ? "⚠️" : "ℹ️"}
      </span>
      {warning.message}
    </div>
  );
}

function AudioMeter({ level }) {
  // -100 ile 0 arasını 0-100% bar'a çevir
  const percent = Math.max(0, Math.min(100, ((level + 100) / 100) * 100));
  const color = level > -30 ? "#EF4444" : level > -50 ? "#F59E0B" : "#22C55E";

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#888" }}>
      <span>🎤</span>
      <div
        style={{
          width: 60,
          height: 6,
          backgroundColor: "#E5E7EB",
          borderRadius: 3,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${percent}%`,
            height: "100%",
            backgroundColor: color,
            borderRadius: 3,
            transition: "width 0.2s, background-color 0.3s",
          }}
        />
      </div>
      <span>{Math.round(level)} dB</span>
    </div>
  );
}

export default function ProctoringOverlay({
  examId,
  sessionId,
  enabled = false,
  intervalMs = 5000,
}) {
  const {
    videoRef,
    warnings,
    audioLevel,
    isActive,
    error,
  } = useProctoring({
    examId,
    sessionId,
    intervalMs,
    enabled,
  });

  return (
    <div
      style={{
        position: "fixed",
        top: 16,
        right: 16,
        zIndex: 1000,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 8,
      }}
    >
      {/* Webcam önizleme (küçük) */}
      <div
        style={{
          width: 160,
          height: 120,
          borderRadius: 12,
          overflow: "hidden",
          border: warnings.length > 0
            ? "3px solid #EF4444"
            : "2px solid #D1D5DB",
          backgroundColor: "#000",
          position: "relative",
          boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: "scaleX(-1)", // ayna görüntüsü
          }}
        />

        {/* Durum göstergesi */}
        <div
          style={{
            position: "absolute",
            top: 6,
            left: 6,
            width: 8,
            height: 8,
            borderRadius: "50%",
            backgroundColor: isActive ? "#22C55E" : "#EF4444",
            boxShadow: isActive
              ? "0 0 6px rgba(34,197,94,0.6)"
              : "0 0 6px rgba(239,68,68,0.6)",
          }}
        />

        {/* Ses seviyesi bar'ı */}
        {isActive && (
          <div style={{ position: "absolute", bottom: 4, left: 6, right: 6 }}>
            <AudioMeter level={audioLevel} />
          </div>
        )}
      </div>

      {/* Hata mesajı */}
      {error && (
        <div
          style={{
            padding: "8px 12px",
            borderRadius: 8,
            backgroundColor: "#FEE2E2",
            color: "#991B1B",
            fontSize: 13,
            maxWidth: 280,
          }}
        >
          {error}
        </div>
      )}

      {/* Uyarılar */}
      {warnings.length > 0 && (
        <div style={{ maxWidth: 320 }}>
          {warnings.map((w, i) => (
            <WarningBanner key={`${w.type}-${i}`} warning={w} />
          ))}
        </div>
      )}

      {/* CSS Animation */}
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          75% { transform: translateX(4px); }
        }
      `}</style>
    </div>
  );
}
