// src/pages/ExamPage.jsx
//
// Sınav sayfası — tüm bug fix'ler uygulanmış tam sürüm.
//
// Düzeltilen ana sorunlar:
//   1. Termination loop (counter 3'ü geçiyordu) — best-effort submit + ref reset KAPATILDI
//   2. handleViolation counter MAX_FS_VIOLATIONS'ı aşıyordu — cap eklendi
//   3. Manuel "Sınavı Bitir" butonu terminatingRef set etmiyordu — wrapper eklendi
//   4. needsFullscreenPrompt'tan çıkış yolu yoktu — "Sınavdan Vazgeç" butonu eklendi
//   5. Boş cevap submit edilirse uyarı yoktu — confirm dialog eklendi
//   6. Auto-submit (süre bitti) sonsuz retry yapıyordu — max 3 retry sınırı
//   7. Yorum satırlarındaki mojibake temizlendi
//   8. OPTION_LABELS module scope'a alındı
//   9. webcamActive defensive olarak needsFullscreenPrompt içeriyor
//  10. Boş sorular varsa açık hata mesajı
//
// FAZ 2 (Mayıs 2026) güncellemeleri:
//   A) Kompakt header — yukarıdaki alan ~250px → ~120px küçültüldü.
//   B) Submit confirm dialog — manuel "Sınavı Tamamla ve Gönder" onay alır.
//   C) Server-time offset (clock skew fix) — RFC 7231 Date header.
//
// FAZ 4 SON FIX (Mayıs 2026) — SUBMITTED defense-in-depth:
//   PATCH 1 — loadAll catch: backend "already submitted" → setSubmitted(true)
//   PATCH 2 — bootProctoring catch: "SUBMITTED" → retry kes, durdur
//   PATCH 3 — snapshot onError: "Oturum kapatıldı" → setSubmitted(true)
//   PATCH 4 — render: submitted + "zaten gönderdiniz" → özel info ekranı
//
//   Bu 4 katman birbirini yedekler. Hangisi önce vurursa zincir reaksiyon
//   başlatır: setSubmitted(true) → webcamActive=false → snapshot/mic durur →
//   bootProctoring guard döner → kullanıcıya temiz mesaj + buton.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Box,
  Typography,
  Button,
  CircularProgress,
  Alert,
  Stack,
  Divider,
  LinearProgress,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import AssignmentTurnedInIcon from "@mui/icons-material/AssignmentTurnedIn";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";

import { getExamPaper, submitExam } from "../api/examAssignments";
import { API_BASE, resolveAssetUrl } from "../api/http";
import { useProctoring } from "../proctoring/useProctoring";
// Hafta 4 Adım 2 — Continuous Webcam Proctoring
import { useWebcamSnapshot, WebcamPreview } from "../proctoring/snapshot";
// Hafta 4 Adım 3 — Mikrofon RMS (KVKK uyumlu, sadece amplitude)
import { useMicRms } from "../proctoring/audioGuard";
import { PROCTORING_EVENT_TYPES } from "../proctoring/browserGuards";

// ─────────────────────────────────────────────────────────────────────────────
// Görsel URL çözümleyici — http.js'deki tek API_BASE üzerinden çalışır.
// ─────────────────────────────────────────────────────────────────────────────
function resolveImageUrl(imageUrl) {
  return resolveAssetUrl(imageUrl);
}

// ─────────────────────────────────────────────────────────────────────────────
// Sabitler
// ─────────────────────────────────────────────────────────────────────────────
const ACCENT = {
  navy: "#0B1F3A",
  navyLight: "#163256",
  amber: "#E8A020",
  success: "#1A7F5A",
  warning: "#D97706",
  danger: "#C0392B",
};

// 3 fullscreen ihlali sonrası otomatik terminate
const MAX_FS_VIOLATIONS = 3;

// Snapshot periyodu (sunum vurgusu: bandwidth ~15MB/sınav)
const SNAPSHOT_INTERVAL_MS = 10_000;

// Süre bittiğinde otomatik submit max retry sayısı (sonsuz döngüyü önler)
const MAX_AUTO_SUBMIT_ATTEMPTS = 3;

// Şık etiketleri (module scope — her render'da yeniden oluşturulmasın)
const OPTION_LABELS = ["A", "B", "C", "D", "E"];

// ─────────────────────────────────────────────────────────────────────────────
// FAZ 4 — SUBMITTED detection helper
// Backend birden çok yerden "SUBMITTED" sinyali döner; hepsini tek yerde yakala.
//   - StudentExamService.getExamPaper: "Exam already submitted"
//   - StudentExamService.submitExam:   "Exam already submitted"
//   - ProctoringService.start:         "Proctoring oturumu başlatılamaz. Önce sınavı başlatmalısınız (status=SUBMITTED)"
//   - SnapshotService.analyze:         "Oturum kapatılmış, snapshot kabul edilmiyor."
// ─────────────────────────────────────────────────────────────────────────────
function isSubmittedError(err) {
  const message = err?.data?.message || err?.message || "";
  if (!message) return false;
  const lower = message.toLowerCase();
  const upper = message.toUpperCase();
  return (
    lower.includes("already submitted") ||
    upper.includes("SUBMITTED") ||
    lower.includes("session closed") ||
    message.includes("kapatıl") ||         // "Oturum kapatılmış..."
    message.includes("Önce sınavı başlatmalısınız")
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Server-time fetch (clock skew fix)
// HTTP RFC 7231 her response'a `Date` header koyar (RFC 1123 format, GMT).
// `clockOffsetMs = serverMs - clientMs`. Pozitif = sunucu ilerde, client geride.
// HEAD request body indirmez; auth gerekmez (public Swagger endpoint).
// ─────────────────────────────────────────────────────────────────────────────
async function fetchServerClockOffsetMs() {
  try {
    const res = await fetch(`${API_BASE}/v3/api-docs`, {
      method: "HEAD",
      cache: "no-store",
    });
    const dateHeader = res.headers.get("Date");
    if (!dateHeader) return 0;
    const serverMs = new Date(dateHeader).getTime();
    if (Number.isNaN(serverMs)) return 0;
    const clientMs = Date.now();
    return serverMs - clientMs;
  } catch (e) {
    console.warn("Server clock offset fetch failed (using client clock):", e);
    return 0;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Utility fonksiyonlar
// ─────────────────────────────────────────────────────────────────────────────
function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatMMSS(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
}

function parseDateSafe(x) {
  if (!x) return null;
  const d = new Date(x);
  return Number.isNaN(d.getTime()) ? null : d;
}

// ─────────────────────────────────────────────────────────────────────────────
// Alt bileşenler (sunum amaçlı)
// ─────────────────────────────────────────────────────────────────────────────

function CompactStat({ icon, label, value, highlight }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 0.7,
        px: 1.2,
        py: 0.5,
        borderRadius: "7px",
        bgcolor: highlight
          ? alpha(ACCENT.amber, isDark ? 0.18 : 0.1)
          : alpha(theme.palette.text.primary, isDark ? 0.06 : 0.04),
        border: `1px solid ${
          highlight ? alpha(ACCENT.amber, 0.5) : theme.palette.divider
        }`,
      }}
    >
      <Box sx={{ color: highlight ? ACCENT.amber : "text.secondary", display: "flex" }}>
        {icon}
      </Box>
      <Typography
        sx={{
          color: "text.disabled",
          fontWeight: 700,
          fontSize: "0.66rem",
          letterSpacing: "0.04em",
          textTransform: "uppercase",
        }}
      >
        {label}
      </Typography>
      <Typography
        sx={{
          color: highlight ? ACCENT.amber : "text.primary",
          fontWeight: 800,
          fontSize: "0.78rem",
          lineHeight: 1,
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

function ProctoringStatusChip() {
  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.6,
        px: 1,
        py: 0.3,
        borderRadius: "999px",
        bgcolor: alpha(ACCENT.success, 0.18),
        border: `1px solid ${alpha(ACCENT.success, 0.55)}`,
      }}
    >
      <Box
        sx={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          bgcolor: ACCENT.success,
          animation: "gssPulse 1.8s infinite",
          "@keyframes gssPulse": {
            "0%, 100%": { opacity: 1, transform: "scale(1)" },
            "50%": { opacity: 0.45, transform: "scale(1.25)" },
          },
        }}
      />
      <Typography
        sx={{
          color: ACCENT.success,
          fontSize: "0.6rem",
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        Gözetim Aktif
      </Typography>
    </Box>
  );
}

function CompactCountdownClock({ secondsLeft, durationSeconds }) {
  const isDark = useTheme().palette.mode === "dark";
  const isLow = secondsLeft != null && secondsLeft <= 300;
  const isCritical = secondsLeft != null && secondsLeft <= 60;
  const pct = durationSeconds
    ? Math.max(0, Math.min(100, (secondsLeft / durationSeconds) * 100))
    : null;

  const accent = isCritical ? ACCENT.danger : isLow ? ACCENT.warning : "#fff";

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.2,
        px: 1.5,
        py: 0.9,
        borderRadius: "10px",
        border: `1.5px solid ${
          isCritical
            ? ACCENT.danger
            : isLow
            ? ACCENT.warning
            : alpha("#fff", 0.25)
        }`,
        bgcolor: isCritical
          ? alpha(ACCENT.danger, isDark ? 0.22 : 0.1)
          : isLow
          ? alpha(ACCENT.warning, isDark ? 0.22 : 0.1)
          : alpha("#fff", 0.08),
        transition: "all 0.4s ease",
        minWidth: 140,
      }}
    >
      <AccessTimeRoundedIcon sx={{ fontSize: 18, color: accent }} />

      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          sx={{
            color: alpha("#fff", 0.55),
            fontWeight: 700,
            fontSize: "0.6rem",
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            lineHeight: 1,
            mb: 0.4,
          }}
        >
          Kalan Süre
        </Typography>
        <Typography
          sx={{
            fontFamily: "'DM Mono', 'Roboto Mono', monospace",
            fontSize: "1.35rem",
            fontWeight: 700,
            lineHeight: 1,
            color: accent,
            letterSpacing: "0.04em",
          }}
        >
          {formatMMSS(secondsLeft)}
        </Typography>
        {pct != null && (
          <LinearProgress
            variant="determinate"
            value={pct}
            sx={{
              mt: 0.5,
              height: 3,
              borderRadius: 999,
              bgcolor: alpha(accent, 0.2),
              "& .MuiLinearProgress-bar": {
                bgcolor: accent,
                transition: "transform 1s linear",
              },
            }}
          />
        )}
      </Box>
    </Box>
  );
}

function NavDot({ number, answered, active, onClick }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  let bgcolor;
  let borderColor;
  let textColor;
  let shadow;

  if (active) {
    bgcolor = ACCENT.navy;
    borderColor = ACCENT.navy;
    textColor = "#fff";
    shadow = `0 0 0 3px ${alpha(ACCENT.navy, isDark ? 0.4 : 0.18)}`;
  } else if (answered) {
    bgcolor = alpha(ACCENT.success, isDark ? 0.2 : 0.12);
    borderColor = ACCENT.success;
    textColor = ACCENT.success;
    shadow = "none";
  } else {
    bgcolor = "background.paper";
    borderColor = theme.palette.divider;
    textColor = "text.secondary";
    shadow = "none";
  }

  return (
    <Tooltip title={answered ? "Cevaplandı" : "Boş"} arrow placement="top">
      <Box
        onClick={onClick}
        sx={{
          width: 40,
          height: 40,
          borderRadius: "8px",
          border: `2px solid ${borderColor}`,
          bgcolor,
          color: textColor,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: "0.82rem",
          cursor: "pointer",
          transition: "all 0.18s ease",
          boxShadow: shadow,
          "&:hover": {
            transform: "translateY(-2px)",
            boxShadow: `0 4px 12px ${alpha(ACCENT.navy, isDark ? 0.35 : 0.18)}`,
            borderColor: ACCENT.navy,
          },
        }}
      >
        {number}
      </Box>
    </Tooltip>
  );
}

function OptionRow({ optionLabel, optionText, selected, onClick }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  return (
    <Box
      onClick={onClick}
      sx={{
        display: "flex",
        alignItems: "flex-start",
        gap: 2,
        p: "14px 18px",
        borderRadius: "10px",
        border: `2px solid ${selected ? ACCENT.navy : theme.palette.divider}`,
        bgcolor: selected
          ? alpha(ACCENT.navy, isDark ? 0.16 : 0.04)
          : "background.paper",
        cursor: "pointer",
        transition: "all 0.18s ease",
        "&:hover": {
          borderColor: ACCENT.navy,
          bgcolor: alpha(ACCENT.navy, isDark ? 0.12 : 0.03),
          transform: "translateX(3px)",
        },
      }}
    >
      <Box
        sx={{
          width: 20,
          height: 20,
          borderRadius: "50%",
          border: `2px solid ${selected ? ACCENT.navy : theme.palette.divider}`,
          bgcolor: "background.paper",
          flexShrink: 0,
          mt: "2px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "all 0.18s ease",
        }}
      >
        {selected && (
          <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: ACCENT.navy }} />
        )}
      </Box>

      <Box
        sx={{
          width: 30,
          height: 30,
          borderRadius: "6px",
          border: `1.5px solid ${selected ? ACCENT.navy : theme.palette.divider}`,
          bgcolor: selected
            ? ACCENT.navy
            : alpha(theme.palette.text.primary, isDark ? 0.08 : 0.04),
          color: selected ? "#fff" : "text.secondary",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 800,
          fontSize: "0.8rem",
          flexShrink: 0,
          transition: "all 0.18s ease",
        }}
      >
        {optionLabel}
      </Box>

      <Typography
        sx={{
          fontWeight: selected ? 700 : 400,
          color: selected ? "text.primary" : "text.secondary",
          lineHeight: 1.6,
          fontSize: "0.96rem",
          pt: "3px",
        }}
      >
        {optionText}
      </Typography>
    </Box>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// Ana Bileşen
// ═════════════════════════════════════════════════════════════════════════════
export default function ExamPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  // ───── State ─────────────────────────────────────────────────────────────
  const [paper, setPaper] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [fullscreenWarningOpen, setFullscreenWarningOpen] = useState(false);
  const [fullscreenViolationCount, setFullscreenViolationCount] = useState(0);
  const [needsFullscreenPrompt, setNeedsFullscreenPrompt] = useState(false);

  // FAZ 2 — Submit confirm dialog state
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);

  // FAZ 2 — Server time offset (clock skew fix).
  const [clockOffsetMs, setClockOffsetMs] = useState(0);

  // FAZ 4 — "Bu sınav zaten gönderildi" özel ekranı için flag
  const [alreadySubmittedScreen, setAlreadySubmittedScreen] = useState(false);

  // ───── Refs ──────────────────────────────────────────────────────────────
  const autoSubmittedRef = useRef(false);
  const autoSubmitAttemptsRef = useRef(0);
  const proctoringStartedRef = useRef(false);
  const mountedRef = useRef(true);
  const terminatingRef = useRef(false);
  const handleTerminateRef = useRef(null);
  const fullscreenWarningOpenRef = useRef(false);

  // ───── Violation handler ─────────────────────────────────────────────────
  const handleViolation = useCallback(() => {
    if (terminatingRef.current) return;

    setFullscreenViolationCount((prev) => {
      if (prev >= MAX_FS_VIOLATIONS) return prev;

      const next = prev + 1;

      if (next >= MAX_FS_VIOLATIONS) {
        terminatingRef.current = true;
        setTimeout(() => {
          if (typeof handleTerminateRef.current === "function") {
            handleTerminateRef.current();
          }
        }, 0);
      }

      setFullscreenWarningOpen(true);
      return next;
    });
  }, []);

  // ───── Proctoring options (stable referans) ──────────────────────────────
  const proctoringOptions = useMemo(
    () => ({
      onFullscreenExit: () => {
        handleViolation();
      },
      onPageHidden: () => {
        if (!document.fullscreenElement || fullscreenWarningOpenRef.current) {
          handleViolation();
        }
      },
    }),
    [handleViolation]
  );

  // ───── Proctoring hook ───────────────────────────────────────────────────
  const { start, stop, requestFullscreen, emitEvent, sessionId } = useProctoring(
    examId,
    proctoringOptions
  );

  // ───── Webcam snapshot (Hafta 4 Adım 2) ──────────────────────────────────
  const webcamActive =
    !!paper && !!sessionId && !submitted && !loading && !needsFullscreenPrompt;

  const { latestResult: snapshotResult, videoRef: webcamVideoRef } =
    useWebcamSnapshot(webcamActive ? sessionId : null, {
      intervalMs: SNAPSHOT_INTERVAL_MS,
      onError: (err) => {
        console.warn("Webcam snapshot error (sınav devam ediyor):", err);

        // FAZ 4 PATCH 3: Backend oturumu kapattıysa snapshot dene-dene anlamsız.
        // submitted=true yap → webcamActive false olur → hook kendi durdurur.
        // alreadySubmittedScreen → render bonus ekrana yönlenir.
        if (isSubmittedError(err)) {
          if (mountedRef.current) {
            setSubmitted(true);
            setAlreadySubmittedScreen(true);
          }
        }
      },
    });

  // ───── Mikrofon RMS (Hafta 4 Adım 3) ─────────────────────────────────────
  useMicRms(webcamActive, {
    onSpike: (data) => {
      emitEvent(PROCTORING_EVENT_TYPES.AUDIO_SPIKE, data, 10);
    },
    onError: (err) => {
      console.warn("Mic RMS error (sınav devam ediyor):", err);
    },
  });

  // ───── Effect: mount/unmount tracking ────────────────────────────────────
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ───── Effect: handleTerminate ref'i güncel tut (stale closure fix) ─────
  // BİLİNÇLİ OLARAK deps array'siz — her render'da ref güncellenir.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    handleTerminateRef.current = handleTerminateExamFromViolation;
  });

  // ───── Effect: warning modal state'ini ref'e mirror'la ──────────────────
  useEffect(() => {
    fullscreenWarningOpenRef.current = fullscreenWarningOpen;
  }, [fullscreenWarningOpen]);

  // ───── Effect: paper yüklendiğinde fullscreen check ──────────────────────
  useEffect(() => {
    if (!paper || loading || submitted) return;
    if (!document.fullscreenElement) {
      setNeedsFullscreenPrompt(true);
    }
  }, [paper, loading, submitted]);

  // ───── Effect: paper'ı yükle + server clock offset hesapla ───────────────
  useEffect(() => {
    let mounted = true;

    async function loadAll() {
      try {
        setLoading(true);
        setError("");

        const [offsetMs, data] = await Promise.all([
          fetchServerClockOffsetMs(),
          getExamPaper(examId),
        ]);

        if (!mounted) return;

        setClockOffsetMs(offsetMs);
        setPaper(data);
        setCurrentIndex(0);

        const durMin = Number(data?.durationMinutes ?? 0);
        if (durMin <= 0) {
          setSecondsLeft(null);
        }

        if (Math.abs(offsetMs) > 60_000) {
          console.warn(
            `Clock skew detected: client is ${Math.round(offsetMs / 1000)}s ` +
              `${offsetMs > 0 ? "behind" : "ahead of"} server.`
          );
        }
      } catch (err) {
        if (!mounted) return;

        // FAZ 4 PATCH 1: Backend SUBMITTED durumunu açıkça söylüyorsa
        // tüm proctoring/snapshot/mic zincirini hızla kapat ve özel ekrana git.
        if (isSubmittedError(err)) {
          setSubmitted(true);
          setAlreadySubmittedScreen(true);
          setError("");  // özel ekranda kendi mesajı var
        } else {
          setError(err?.data?.message || err?.message || "Sınav yüklenemedi.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadAll();

    return () => {
      mounted = false;
    };
  }, [examId]);

  // ───── Effect: proctoring boot ───────────────────────────────────────────
  useEffect(() => {
    if (
      !examId ||
      !paper ||
      loading ||
      submitted ||
      proctoringStartedRef.current ||
      needsFullscreenPrompt
    ) {
      return;
    }

    let cancelled = false;
    let retryTimer = null;

    async function bootProctoring(attempt = 1) {
      try {
        proctoringStartedRef.current = true;
        await start();
      } catch (err) {
        console.error(`Proctoring start attempt ${attempt} failed:`, err);
        proctoringStartedRef.current = false;

        if (cancelled || !mountedRef.current) return;

        // FAZ 4 PATCH 2: Backend "sınav SUBMITTED" dediyse retry anlamsız.
        // Zinciri hemen kapat + özel ekrana git.
        if (isSubmittedError(err)) {
          console.warn("Proctoring boot iptal — sınav zaten gönderilmiş.");
          setSubmitted(true);
          setAlreadySubmittedScreen(true);
          return;
        }

        if (attempt < 3) {
          retryTimer = setTimeout(() => bootProctoring(attempt + 1), 800);
          return;
        }

        console.warn(
          "Proctoring couldn't be initialized after 3 attempts. " +
            "Sınav cevapları submit edilirken yine kaydedilecek."
        );
      }
    }

    bootProctoring();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [examId, paper, loading, submitted, start, needsFullscreenPrompt]);

  // ───── Effect: unmount'ta proctoring'i durdur ────────────────────────────
  useEffect(() => {
    return () => {
      stop();
      proctoringStartedRef.current = false;
    };
  }, [stop]);

  // ───── Effect: süre sayacı (server-time-corrected) ───────────────────────
  useEffect(() => {
    if (paper == null || submitted) return;

    const examEndAtMs = parseDateSafe(paper?.examEndAt)?.getTime() ?? null;
    const startedAtMs = parseDateSafe(paper?.startedAt)?.getTime() ?? null;
    const durMin = Number(paper?.durationMinutes ?? 0);

    if (durMin <= 0) return;

    let deadlineMs;
    if (examEndAtMs != null) {
      deadlineMs = examEndAtMs;
    } else if (startedAtMs != null) {
      deadlineMs = startedAtMs + durMin * 60 * 1000;
    } else {
      deadlineMs = Date.now() + clockOffsetMs + durMin * 60 * 1000;
    }

    function tick() {
      const correctedNowMs = Date.now() + clockOffsetMs;
      const remainingMs = deadlineMs - correctedNowMs;
      setSecondsLeft(Math.max(0, Math.floor(remainingMs / 1000)));
    }

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [paper, submitted, clockOffsetMs]);

  // ───── Derived state ─────────────────────────────────────────────────────
  const totalQuestions = paper?.questions?.length ?? 0;

  const answeredCount = useMemo(() => {
    if (!paper?.questions) return 0;
    return paper.questions.filter((q) => answers[q.questionId]).length;
  }, [paper, answers]);

  const progressPct = useMemo(() => {
    return totalQuestions ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  }, [answeredCount, totalQuestions]);

  const durationSeconds = useMemo(() => {
    const m = Number(paper?.durationMinutes ?? 0);
    return m > 0 ? m * 60 : 0;
  }, [paper]);

  const currentQuestion = paper?.questions?.[currentIndex] ?? null;

  // ───── Handlers ──────────────────────────────────────────────────────────
  function handleSelect(questionId, optionId) {
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  }

  async function handleEnterFullscreenManually() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      setNeedsFullscreenPrompt(false);
    } catch (err) {
      console.error("Manual fullscreen request failed:", err);
      setError(
        "Tam ekran etkinleştirilemedi. Tarayıcı izinlerini kontrol edip tekrar deneyin."
      );
    }
  }

  async function handleAbandonFromPrompt() {
    const ok = window.confirm(
      "Sınavdan çıkmak istediğine emin misin? Hiçbir cevap kaydedilmeyecek."
    );
    if (!ok) return;

    try {
      await stop();
    } catch (err) {
      console.warn("Proctoring stop warning:", err);
    } finally {
      proctoringStartedRef.current = false;
      navigate("/student/exams", { replace: true });
    }
  }

  async function handleReturnToFullscreen() {
    try {
      await requestFullscreen();
      setFullscreenWarningOpen(false);
    } catch (err) {
      console.error("Manual fullscreen request failed:", err);
      try {
        await emitEvent(
          PROCTORING_EVENT_TYPES.FULLSCREEN_VIOLATION_TERMINATED,
          { violationCount: fullscreenViolationCount },
          50
        );
      } catch (e) {
        console.warn("emitEvent FULLSCREEN_REENTER_FAILED failed:", e);
      }
    }
  }

  function triggerManualTermination() {
    if (terminatingRef.current) return;
    terminatingRef.current = true;
    handleTerminateExamFromViolation();
  }

  async function handleTerminateExamFromViolation() {
    if (submitted) return;

    setSubmitting(true);
    setError("");

    try {
      await emitEvent(
        "FULLSCREEN_VIOLATION_TERMINATED",
        { violationCount: fullscreenViolationCount },
        50
      );
    } catch (e) {
      console.warn("Termination event failed (devam ediyor):", e);
    }

    try {
      const payload = Object.entries(answers).map(([questionId, optionId]) => ({
        questionId: Number(questionId),
        optionId: Number(optionId),
      }));
      await submitExam(examId, payload);
    } catch (submitErr) {
      console.warn(
        "Submit failed during forced termination (devam ediyor):",
        submitErr
      );
    }

    setSubmitted(true);
    setFullscreenWarningOpen(false);
    setNeedsFullscreenPrompt(false);

    try {
      await stop();
    } catch (err) {
      console.warn("Proctoring stop warning:", err);
    } finally {
      proctoringStartedRef.current = false;
    }

    setSubmitting(false);

    alert(
      "Sınav güvenlik ihlali nedeniyle sonlandırıldı.\n\n" +
        "Cevapların (varsa) kaydedilmiş olabilir. " +
        "Sınavlarım sayfasından durumu kontrol edebilirsin."
    );

    navigate("/student/exams", { replace: true });
  }

  function requestManualSubmit() {
    if (!paper || submitted || submitting) return;
    setSubmitConfirmOpen(true);
  }

  async function handleConfirmedSubmit() {
    setSubmitConfirmOpen(false);
    await doSubmit(false);
  }

  async function doSubmit(isAuto = false) {
    if (!paper || submitted || submitting) return;

    try {
      setSubmitting(true);
      setError("");

      try {
        await stop();
      } catch (stopErr) {
        console.warn("Proctoring stop warning:", stopErr);
      } finally {
        proctoringStartedRef.current = false;
      }

      const payload = Object.entries(answers).map(([questionId, optionId]) => ({
        questionId: Number(questionId),
        optionId: Number(optionId),
      }));

      await submitExam(examId, payload);

      setSubmitted(true);

      alert(
        "Sınav başarıyla teslim edildi ✅\n\n" +
          "Cevapların kaydedildi. Sonuçlar öğretmen değerlendirmesinden sonra " +
          "Sınavlarım sayfasında görüntülenebilecek." +
          (isAuto ? "\n\n⚠️ Süre dolduğu için otomatik gönderildi." : "")
      );

      navigate("/student/exams", { replace: true });
    } catch (err) {
      // FAZ 4: Submit ederken backend "already submitted" derse, kullanıcıyı
      // sonsuz "Tekrar dene" döngüsünde bırakma → özel ekrana git.
      if (isSubmittedError(err)) {
        setSubmitted(true);
        setAlreadySubmittedScreen(true);
        setError("");
      } else {
        setError(
          err?.data?.message || err?.message || "Gönderme başarısız. Tekrar deneyin."
        );
      }

      if (isAuto) {
        if (autoSubmitAttemptsRef.current < MAX_AUTO_SUBMIT_ATTEMPTS) {
          autoSubmittedRef.current = false;
        } else {
          console.warn(
            "Auto-submit failed " + MAX_AUTO_SUBMIT_ATTEMPTS + " times, giving up."
          );
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  // ───── Effect: süre dolduğunda otomatik submit (retry sınırlı) ──────────
  useEffect(() => {
    if (secondsLeft == null || submitted || submitting) return;

    if (
      secondsLeft <= 0 &&
      !autoSubmittedRef.current &&
      autoSubmitAttemptsRef.current < MAX_AUTO_SUBMIT_ATTEMPTS
    ) {
      autoSubmittedRef.current = true;
      autoSubmitAttemptsRef.current += 1;
      doSubmit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, submitted, submitting]);

  async function handleBackToExams() {
    try {
      await stop();
    } catch (err) {
      console.warn("Proctoring stop warning:", err);
    } finally {
      proctoringStartedRef.current = false;
      navigate("/student/exams");
    }
  }

  // ═════════════════════════════════════════════════════════════════════════
  // Render
  // ═════════════════════════════════════════════════════════════════════════

  if (loading) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          bgcolor: "background.default",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          gap: 2,
        }}
      >
        <CircularProgress color="primary" />
        <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
          Sınav soruları yükleniyor...
        </Typography>
      </Box>
    );
  }

  // FAZ 4 PATCH 4: Sınav zaten gönderildi — özel temiz ekran.
  // Patch 1, 2, veya 3'ten herhangi biri tetiklemiş olabilir.
  if (alreadySubmittedScreen) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          bgcolor: "background.default",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          px: 3,
        }}
      >
        <Box sx={{ maxWidth: 480, width: "100%" }}>
          <Box
            sx={{
              bgcolor: "background.paper",
              borderRadius: 3,
              border: `1.5px solid ${theme.palette.divider}`,
              p: { xs: 3, md: 4 },
              textAlign: "center",
              boxShadow: isDark
                ? `0 4px 20px ${alpha("#000", 0.4)}`
                : `0 4px 16px ${alpha(ACCENT.navy, 0.08)}`,
            }}
          >
            <Box
              sx={{
                width: 64,
                height: 64,
                borderRadius: "50%",
                bgcolor: alpha(ACCENT.success, isDark ? 0.2 : 0.12),
                border: `2px solid ${alpha(ACCENT.success, 0.4)}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                mx: "auto",
                mb: 2,
              }}
            >
              <CheckCircleRoundedIcon sx={{ fontSize: 36, color: ACCENT.success }} />
            </Box>

            <Typography
              sx={{ fontWeight: 800, fontSize: "1.15rem", mb: 1 }}
            >
              Bu Sınavı Zaten Gönderdiniz
            </Typography>

            <Typography
              sx={{ color: "text.secondary", lineHeight: 1.7, mb: 3 }}
            >
              Cevaplarınız sistemde kayıtlı. Sonuçları öğretmen değerlendirmesinden
              sonra <strong>Sınavlarım</strong> sayfasında görüntüleyebilirsin.
            </Typography>

            <Button
              fullWidth
              variant="contained"
              startIcon={<ArrowBackRoundedIcon />}
              onClick={handleBackToExams}
              sx={{
                py: 1.3,
                borderRadius: "10px",
                bgcolor: ACCENT.navy,
                fontWeight: 800,
                fontSize: "0.9rem",
                textTransform: "none",
                "&:hover": { bgcolor: ACCENT.navyLight },
              }}
            >
              Sınavlarıma Dön
            </Button>
          </Box>
        </Box>
      </Box>
    );
  }

  if (!paper) {
    return (
      <Box sx={{ maxWidth: 540, mx: "auto", mt: 8, px: 3 }}>
        <Alert severity="error" sx={{ borderRadius: 3, mb: 2 }}>
          {error || "Sınav bulunamadı veya erişim izniniz yok."}
        </Alert>

        <Button
          variant="outlined"
          startIcon={<ArrowBackRoundedIcon />}
          onClick={handleBackToExams}
          sx={{ borderRadius: "8px", fontWeight: 700, textTransform: "none" }}
        >
          Sınavlara Dön
        </Button>
      </Box>
    );
  }

  if (totalQuestions === 0) {
    return (
      <Box sx={{ maxWidth: 540, mx: "auto", mt: 8, px: 3 }}>
        <Alert severity="warning" sx={{ borderRadius: 3, mb: 2 }}>
          Bu sınavda hiç soru tanımlanmamış. Öğretmeninizle iletişime geçin.
        </Alert>

        <Button
          variant="outlined"
          startIcon={<ArrowBackRoundedIcon />}
          onClick={handleBackToExams}
          sx={{ borderRadius: "8px", fontWeight: 700, textTransform: "none" }}
        >
          Sınavlara Dön
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      {/* Webcam preview (sağ üst köşe, fixed) */}
      {webcamActive && (
        <WebcamPreview videoRef={webcamVideoRef} result={snapshotResult} />
      )}

      <Box sx={{ maxWidth: 1100, mx: "auto", px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>

        {/* KOMPAKT HEADER */}
        <Box
          sx={{
            borderRadius: "12px",
            overflow: "hidden",
            mb: 2,
            boxShadow: isDark
              ? `0 2px 16px ${alpha("#000", 0.4)}`
              : `0 2px 14px ${alpha(ACCENT.navy, 0.08)}`,
          }}
        >
          {/* Navy bar */}
          <Box
            sx={{
              bgcolor: isDark ? alpha(ACCENT.navy, 0.95) : ACCENT.navy,
              px: { xs: 2, md: 2.8 },
              py: 1.4,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 2,
              flexWrap: "wrap",
            }}
          >
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 0.4 }}>
                <Typography
                  sx={{
                    color: alpha("#fff", 0.5),
                    fontSize: "0.62rem",
                    fontWeight: 700,
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                  }}
                >
                  Çevrimiçi Sınav
                </Typography>
                {webcamActive && <ProctoringStatusChip />}
              </Stack>
              <Typography
                sx={{
                  color: "#fff",
                  fontWeight: 800,
                  fontSize: { xs: "0.95rem", md: "1.1rem" },
                  lineHeight: 1.25,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {paper.title}
              </Typography>
            </Box>

            {secondsLeft != null && (
              <CompactCountdownClock
                secondsLeft={secondsLeft}
                durationSeconds={durationSeconds}
              />
            )}
          </Box>

          {/* Sub-row */}
          <Box
            sx={{
              bgcolor: "background.paper",
              borderTop: `2px solid ${ACCENT.amber}`,
              px: { xs: 2, md: 2.8 },
              py: 1.1,
              display: "flex",
              alignItems: "center",
              gap: { xs: 1, md: 1.5 },
              flexWrap: "wrap",
            }}
          >
            <CompactStat
              icon={<HelpOutlineRoundedIcon sx={{ fontSize: 14 }} />}
              label="Soru"
              value={`${currentIndex + 1}/${totalQuestions}`}
            />
            <CompactStat
              icon={<CheckCircleRoundedIcon sx={{ fontSize: 14 }} />}
              label="Cevap"
              value={`${answeredCount}/${totalQuestions}`}
              highlight={answeredCount > 0}
            />

            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                flex: 1,
                minWidth: 120,
              }}
            >
              <LinearProgress
                variant="determinate"
                value={progressPct}
                sx={{
                  flex: 1,
                  height: 7,
                  borderRadius: 999,
                  bgcolor: alpha(theme.palette.text.primary, isDark ? 0.12 : 0.08),
                  "& .MuiLinearProgress-bar": {
                    bgcolor: progressPct === 100 ? ACCENT.success : ACCENT.navy,
                    borderRadius: 999,
                    transition: "transform 0.5s ease",
                  },
                }}
              />
              <Typography
                sx={{
                  color: progressPct === 100 ? ACCENT.success : "text.secondary",
                  fontWeight: 800,
                  fontSize: "0.78rem",
                  minWidth: 38,
                  textAlign: "right",
                }}
              >
                %{progressPct}
              </Typography>
            </Box>
          </Box>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: "10px" }}>
            {error}
          </Alert>
        )}

        {/* ANA İÇERİK */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", lg: "1fr 280px" },
            gap: 2,
            alignItems: "start",
          }}
        >
          {currentQuestion && (
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "12px",
                border: `1.5px solid ${theme.palette.divider}`,
                overflow: "hidden",
                boxShadow: isDark
                  ? `0 2px 12px ${alpha("#000", 0.3)}`
                  : `0 2px 10px ${alpha(ACCENT.navy, 0.05)}`,
              }}
            >
              {/* Soru kartı header */}
              <Box
                sx={{
                  px: { xs: 2, md: 3 },
                  py: 1.6,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  bgcolor: isDark
                    ? alpha(theme.palette.background.paper, 0.6)
                    : alpha("#F8FAFC", 1),
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.2 }}>
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: "8px",
                      bgcolor: ACCENT.navy,
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 800,
                      fontSize: "0.85rem",
                    }}
                  >
                    {currentIndex + 1}
                  </Box>

                  <Box>
                    <Typography
                      sx={{
                        color: "text.disabled",
                        fontSize: "0.65rem",
                        fontWeight: 700,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        lineHeight: 1,
                      }}
                    >
                      Soru
                    </Typography>
                    <Typography
                      sx={{
                        color: "text.primary",
                        fontWeight: 700,
                        fontSize: "0.82rem",
                        mt: 0.2,
                      }}
                    >
                      {currentIndex + 1} / {totalQuestions}
                    </Typography>
                  </Box>
                </Box>

                {answers[currentQuestion.questionId] && (
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 0.7,
                      px: 1.2,
                      py: 0.4,
                      borderRadius: "7px",
                      bgcolor: alpha(ACCENT.success, isDark ? 0.2 : 0.1),
                      border: `1.5px solid ${alpha(ACCENT.success, 0.35)}`,
                    }}
                  >
                    <CheckCircleRoundedIcon sx={{ fontSize: 14, color: ACCENT.success }} />
                    <Typography
                      sx={{
                        color: ACCENT.success,
                        fontWeight: 700,
                        fontSize: "0.72rem",
                      }}
                    >
                      Cevaplandı
                    </Typography>
                  </Box>
                )}
              </Box>

              <Box sx={{ px: { xs: 2, md: 3 }, pt: 2.5, pb: 2 }}>
                {/* GÖRSEL */}
                {currentQuestion.imageUrl && (
                  <Box
                    sx={{
                      mb: 2,
                      display: "flex",
                      justifyContent: "center",
                      width: "100%",
                    }}
                  >
                    <Box
                      component="img"
                      src={resolveImageUrl(currentQuestion.imageUrl)}
                      alt="Soru görseli"
                      draggable={false}
                      onError={(e) => {
                        console.warn(
                          "Soru görseli yüklenemedi:",
                          currentQuestion.imageUrl
                        );
                        e.currentTarget.style.display = "none";
                        if (e.currentTarget.parentElement) {
                          e.currentTarget.parentElement.style.display = "none";
                        }
                      }}
                      sx={{
                        maxWidth: "100%",
                        maxHeight: 380,
                        borderRadius: 2,
                        border: `1px solid ${theme.palette.divider}`,
                        boxShadow: theme.palette.mode === "dark" ? 0 : 2,
                        objectFit: "contain",
                        bgcolor: alpha(theme.palette.background.default, 0.5),
                        userSelect: "none",
                        WebkitUserDrag: "none",
                      }}
                    />
                  </Box>
                )}

                {/* SORU METNİ */}
                <Typography
                  sx={{
                    fontSize: { xs: "1rem", md: "1.08rem" },
                    fontWeight: 600,
                    lineHeight: 1.7,
                    color: "text.primary",
                    mb: currentQuestion.codeBlock ? 2 : 2.5,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                >
                  {currentQuestion.text}
                </Typography>

                {/* KOD BLOĞU */}
                {currentQuestion.codeBlock && (
                  <Box
                    sx={{
                      mb: 2.5,
                      borderRadius: 2,
                      overflow: "hidden",
                      border: `1px solid ${alpha(theme.palette.divider, 0.6)}`,
                      bgcolor: "#1e293b",
                    }}
                  >
                    <Box
                      sx={{
                        px: 1.75,
                        py: 0.75,
                        bgcolor: "#0f172a",
                        borderBottom: `1px solid ${alpha("#fff", 0.08)}`,
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                      }}
                    >
                      <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#ef4444" }} />
                      <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#f59e0b" }} />
                      <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#10b981" }} />
                      <Typography
                        sx={{
                          ml: 1,
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          color: alpha("#fff", 0.55),
                          letterSpacing: 0.5,
                          textTransform: "uppercase",
                        }}
                      >
                        Kod
                      </Typography>
                    </Box>

                    <Box
                      component="pre"
                      sx={{
                        m: 0,
                        p: 2,
                        color: "#e2e8f0",
                        fontFamily:
                          'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", "Courier New", monospace',
                        fontSize: "0.875rem",
                        lineHeight: 1.65,
                        overflowX: "auto",
                        whiteSpace: "pre",
                        maxHeight: 360,
                        userSelect: "none",
                        WebkitUserSelect: "none",
                        MozUserSelect: "none",
                        msUserSelect: "none",
                      }}
                    >
                      {currentQuestion.codeBlock}
                    </Box>
                  </Box>
                )}

                {/* ŞIKLAR */}
                <Stack spacing={1.2}>
                  {currentQuestion.options.map((opt, idx) => (
                    <OptionRow
                      key={opt.optionId}
                      optionLabel={OPTION_LABELS[idx] || String(idx + 1)}
                      optionText={opt.text}
                      selected={
                        Number(answers[currentQuestion.questionId]) ===
                        Number(opt.optionId)
                      }
                      onClick={() =>
                        handleSelect(currentQuestion.questionId, Number(opt.optionId))
                      }
                    />
                  ))}
                </Stack>
              </Box>

              {/* Soru kartı footer */}
              <Box
                sx={{
                  px: { xs: 2, md: 3 },
                  py: 1.6,
                  borderTop: `1.5px solid ${theme.palette.divider}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1.5,
                  flexWrap: "wrap",
                }}
              >
                <Button
                  variant="outlined"
                  startIcon={<ArrowBackRoundedIcon />}
                  onClick={() => setCurrentIndex((p) => Math.max(0, p - 1))}
                  disabled={currentIndex === 0}
                  sx={navBtnSx(theme)}
                >
                  Önceki Soru
                </Button>

                <Typography
                  sx={{
                    color: "text.disabled",
                    fontWeight: 600,
                    fontSize: "0.78rem",
                  }}
                >
                  {currentIndex + 1} / {totalQuestions}
                </Typography>

                <Button
                  variant="outlined"
                  endIcon={<ArrowForwardRoundedIcon />}
                  onClick={() =>
                    setCurrentIndex((p) => Math.min(totalQuestions - 1, p + 1))
                  }
                  disabled={currentIndex === totalQuestions - 1}
                  sx={navBtnSx(theme)}
                >
                  Sonraki Soru
                </Button>
              </Box>
            </Box>
          )}

          {/* SIDEBAR */}
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "12px",
                border: `1.5px solid ${theme.palette.divider}`,
                overflow: "hidden",
                boxShadow: isDark
                  ? `0 2px 12px ${alpha("#000", 0.3)}`
                  : `0 2px 10px ${alpha(ACCENT.navy, 0.05)}`,
              }}
            >
              <Box
                sx={{
                  px: 2.2,
                  py: 1.5,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  bgcolor: isDark
                    ? alpha(theme.palette.background.paper, 0.6)
                    : alpha("#F8FAFC", 1),
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "0.85rem" }}>
                  Soru Gezgini
                </Typography>
                <Typography sx={{ color: "text.disabled", fontSize: "0.72rem", mt: 0.2 }}>
                  Herhangi bir soruya atla
                </Typography>
              </Box>

              <Box sx={{ p: 2.2 }}>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                  {paper.questions.map((q, idx) => (
                    <NavDot
                      key={q.questionId}
                      number={idx + 1}
                      answered={!!answers[q.questionId]}
                      active={idx === currentIndex}
                      onClick={() => setCurrentIndex(idx)}
                    />
                  ))}
                </Box>

                <Divider sx={{ my: 1.8 }} />

                <Stack spacing={0.7}>
                  {[
                    { color: ACCENT.navy, border: ACCENT.navy, bg: ACCENT.navy, label: "Aktif soru", isSolid: true },
                    { color: ACCENT.success, border: ACCENT.success, bg: alpha(ACCENT.success, isDark ? 0.2 : 0.12), label: "Cevaplandı" },
                    { color: theme.palette.divider, border: theme.palette.divider, bg: "transparent", label: "Boş" },
                  ].map((item) => (
                    <Stack key={item.label} direction="row" alignItems="center" gap={1}>
                      <Box
                        sx={{
                          width: 13,
                          height: 13,
                          borderRadius: "3px",
                          bgcolor: item.isSolid ? item.color : item.bg,
                          border: `2px solid ${item.border}`,
                        }}
                      />
                      <Typography sx={{ color: "text.disabled", fontSize: "0.74rem" }}>
                        {item.label}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Box>
            </Box>

            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "12px",
                border: `1.5px solid ${theme.palette.divider}`,
                overflow: "hidden",
                boxShadow: isDark
                  ? `0 2px 12px ${alpha("#000", 0.3)}`
                  : `0 2px 10px ${alpha(ACCENT.navy, 0.05)}`,
              }}
            >
              <Box
                sx={{
                  px: 2.2,
                  py: 1.5,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  bgcolor: isDark
                    ? alpha(theme.palette.background.paper, 0.6)
                    : alpha("#F8FAFC", 1),
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "0.85rem" }}>
                  Sınav Özeti
                </Typography>
              </Box>

              <Box sx={{ p: 2.2 }}>
                {[
                  { label: "Toplam Soru", value: totalQuestions },
                  { label: "Cevaplanan", value: answeredCount, accent: answeredCount > 0 },
                  { label: "Boş Bırakılan", value: totalQuestions - answeredCount, warn: totalQuestions - answeredCount > 0 },
                ].map((row) => (
                  <Box
                    key={row.label}
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      py: 0.8,
                      borderBottom: `1px solid ${theme.palette.divider}`,
                      "&:last-of-type": { borderBottom: "none" },
                    }}
                  >
                    <Typography sx={{ color: "text.secondary", fontSize: "0.82rem" }}>
                      {row.label}
                    </Typography>
                    <Typography
                      sx={{
                        fontWeight: 800,
                        fontSize: "0.86rem",
                        color: row.warn && row.value > 0
                          ? ACCENT.warning
                          : row.accent
                          ? ACCENT.success
                          : "text.primary",
                      }}
                    >
                      {row.value}
                    </Typography>
                  </Box>
                ))}

                <Button
                  fullWidth
                  variant="contained"
                  onClick={requestManualSubmit}
                  disabled={submitting || submitted}
                  startIcon={<AssignmentTurnedInIcon />}
                  sx={{
                    mt: 2,
                    py: 1.3,
                    borderRadius: "10px",
                    bgcolor: isDark ? alpha(ACCENT.navy, 0.85) : ACCENT.navy,
                    fontWeight: 800,
                    fontSize: "0.9rem",
                    textTransform: "none",
                    letterSpacing: "0.02em",
                    boxShadow: `0 4px 14px ${alpha(ACCENT.navy, isDark ? 0.4 : 0.25)}`,
                    "&:hover": {
                      bgcolor: isDark ? alpha(ACCENT.navy, 0.65) : ACCENT.navyLight,
                    },
                    "&:disabled": {
                      bgcolor: alpha(theme.palette.text.primary, 0.12),
                      color: alpha(theme.palette.text.primary, 0.3),
                    },
                  }}
                >
                  {submitting ? "Gönderiliyor..." : "Sınavı Tamamla ve Gönder"}
                </Button>

                <Button
                  fullWidth
                  variant="text"
                  onClick={handleBackToExams}
                  disabled={submitting}
                  sx={{
                    mt: 0.8,
                    py: 0.9,
                    borderRadius: "10px",
                    color: "text.secondary",
                    fontWeight: 600,
                    fontSize: "0.8rem",
                    textTransform: "none",
                    "&:hover": {
                      bgcolor: alpha(theme.palette.text.primary, isDark ? 0.08 : 0.04),
                    },
                  }}
                >
                  Vazgeç / Sınavlarıma Dön
                </Button>
              </Box>
            </Box>

            <Box
              sx={{
                display: "flex",
                gap: 1,
                px: 1.5,
                py: 1.2,
                borderRadius: "10px",
                bgcolor: alpha(theme.palette.text.primary, isDark ? 0.07 : 0.04),
                border: `1px solid ${theme.palette.divider}`,
              }}
            >
              <InfoOutlinedIcon
                sx={{ fontSize: 16, color: "text.secondary", flexShrink: 0, mt: "1px" }}
              />
              <Typography sx={{ color: "text.secondary", fontSize: "0.74rem", lineHeight: 1.55 }}>
                Süre bittiğinde sınav <strong>otomatik gönderilir</strong>.
                Sayfayı yenilemek süreyi etkilemez.
              </Typography>
            </Box>
          </Box>
        </Box>

        <Box sx={{ height: 48 }} />
      </Box>

      {/* Dialog: zorunlu fullscreen prompt */}
      <Dialog open={needsFullscreenPrompt} disableEscapeKeyDown maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Tam Ekran Gerekli</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: "text.secondary", lineHeight: 1.7 }}>
            Sınav güvenliği için tam ekran modu zorunludur. Sınava başlamak için
            aşağıdaki butona tıklayın.
          </Typography>
          {error && (
            <Alert severity="error" sx={{ mt: 2, borderRadius: 2 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, justifyContent: "space-between" }}>
          <Button
            variant="text"
            color="error"
            onClick={handleAbandonFromPrompt}
            sx={{ textTransform: "none", borderRadius: 2 }}
          >
            Sınavdan Vazgeç
          </Button>
          <Button
            variant="contained"
            onClick={handleEnterFullscreenManually}
            sx={{ textTransform: "none", borderRadius: 2 }}
          >
            Tam Ekrana Geç ve Başla
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog: fullscreen ihlal uyarısı */}
      <Dialog open={fullscreenWarningOpen} disableEscapeKeyDown maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Tam Ekran Modundan Çıkıldı</DialogTitle>
        <DialogContent>
          <Typography sx={{ color: "text.secondary", lineHeight: 1.7 }}>
            Sınav güvenliği için tam ekran modu zorunludur. Lütfen sınava devam etmek
            için yeniden tam ekran moduna dönün.
          </Typography>

          <Typography sx={{ mt: 2, fontWeight: 700, color: "warning.main" }}>
            İhlal sayısı: {Math.min(fullscreenViolationCount, MAX_FS_VIOLATIONS)} /{" "}
            {MAX_FS_VIOLATIONS}
          </Typography>

          {fullscreenViolationCount >= MAX_FS_VIOLATIONS - 1 &&
            fullscreenViolationCount < MAX_FS_VIOLATIONS && (
              <Alert severity="error" sx={{ mt: 1.5, borderRadius: 2 }}>
                <strong>Son uyarı:</strong> Bir kez daha tam ekrandan çıkarsanız sınav
                otomatik olarak sonlandırılacak.
              </Alert>
            )}

          {fullscreenViolationCount >= MAX_FS_VIOLATIONS && (
            <Alert severity="error" sx={{ mt: 1.5, borderRadius: 2 }}>
              <strong>Sınav sonlandırılıyor.</strong> Mevcut cevapların kaydediliyor
              ve Sınavlarım sayfasına yönlendiriliyorsun.
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            variant="outlined"
            color="error"
            onClick={triggerManualTermination}
            disabled={submitting}
            sx={{ textTransform: "none", borderRadius: 2 }}
          >
            {submitting ? "Bitiriliyor..." : "Sınavı Bitir"}
          </Button>
          <Button
            variant="contained"
            onClick={handleReturnToFullscreen}
            disabled={submitting || fullscreenViolationCount >= MAX_FS_VIOLATIONS}
            sx={{ textTransform: "none", borderRadius: 2 }}
          >
            Tam Ekrana Dön
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog: SUBMIT CONFIRM */}
      <Dialog
        open={submitConfirmOpen}
        onClose={() => !submitting && setSubmitConfirmOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800, display: "flex", alignItems: "center", gap: 1 }}>
          <WarningAmberRoundedIcon sx={{ color: ACCENT.warning }} />
          Sınavı Göndermek İstiyor Musun?
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ color: "text.secondary", lineHeight: 1.7, mb: 2 }}>
            Cevapların gönderildikten sonra <strong>değiştirilemez</strong>. Devam
            etmeden önce özet:
          </Typography>

          <Box
            sx={{
              borderRadius: 2,
              border: `1.5px solid ${theme.palette.divider}`,
              overflow: "hidden",
              mb: 1.5,
            }}
          >
            {[
              { label: "Toplam Soru", value: totalQuestions, color: "text.primary" },
              {
                label: "Cevaplanan",
                value: answeredCount,
                color: answeredCount > 0 ? ACCENT.success : "text.primary",
              },
              {
                label: "Boş Bırakılan",
                value: totalQuestions - answeredCount,
                color: (totalQuestions - answeredCount) > 0 ? ACCENT.warning : "text.primary",
              },
            ].map((row, idx, arr) => (
              <Box
                key={row.label}
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  px: 2,
                  py: 1.1,
                  borderBottom: idx < arr.length - 1
                    ? `1px solid ${theme.palette.divider}`
                    : "none",
                  bgcolor: idx % 2 === 1
                    ? alpha(theme.palette.text.primary, isDark ? 0.03 : 0.015)
                    : "transparent",
                }}
              >
                <Typography sx={{ color: "text.secondary", fontSize: "0.85rem" }}>
                  {row.label}
                </Typography>
                <Typography sx={{ fontWeight: 800, fontSize: "0.95rem", color: row.color }}>
                  {row.value}
                </Typography>
              </Box>
            ))}
          </Box>

          {(totalQuestions - answeredCount) > 0 && (
            <Alert severity="warning" sx={{ borderRadius: 2 }}>
              {totalQuestions - answeredCount} soruyu boş bıraktın. Yine de gönderirsen
              boş sorular için puan alamazsın.
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            variant="text"
            onClick={() => setSubmitConfirmOpen(false)}
            disabled={submitting}
            sx={{ textTransform: "none", borderRadius: 2, fontWeight: 700 }}
          >
            Vazgeç
          </Button>
          <Button
            variant="contained"
            onClick={handleConfirmedSubmit}
            disabled={submitting}
            startIcon={<AssignmentTurnedInIcon />}
            sx={{
              textTransform: "none",
              borderRadius: 2,
              fontWeight: 800,
              bgcolor: ACCENT.navy,
              "&:hover": { bgcolor: ACCENT.navyLight },
            }}
          >
            {submitting ? "Gönderiliyor..." : "Evet, Gönder"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function navBtnSx(theme) {
  return {
    textTransform: "none",
    borderRadius: "9px",
    fontWeight: 700,
    fontSize: "0.82rem",
    borderColor: theme.palette.divider,
    color: "text.primary",
    px: 1.8,
    "&:hover": {
      borderColor: ACCENT.navy,
      color: ACCENT.navy,
      bgcolor: alpha(ACCENT.navy, theme.palette.mode === "dark" ? 0.1 : 0.04),
    },
    "&:disabled": {
      borderColor: theme.palette.divider,
      color: "text.disabled",
    },
  };
}