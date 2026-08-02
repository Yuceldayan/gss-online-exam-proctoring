// src/pages/proctoring/snapshot.jsx
//
// Hafta 4 Adım 2 — Continuous Webcam Proctoring (frontend tarafı)
// Hafta 6 Adım 6.1 — Telefon tespiti (PHONE_DETECTED) WebcamPreview'a entegre
//
// BUG FIX'LER:
//  1. setInterval/setTimeout primitive number döner; property atayamayız.
//     Çözüm: ayrı `firstShotTimerRef`.
//  2. canvasRef hiç DOM'a bağlanmıyordu → captureAndSend her zaman early return
//     ediyordu → snapshot'lar hiç gönderilmiyordu.
//     Çözüm: canvas'ı `document.createElement('canvas')` ile lazy init et.
//     DOM'a eklenmesine gerek yok, offscreen drawing yapıyor.
//
// GÜNCELLEME (Mayıs 2026):
//  - Çözünürlük 640x480 → 1280x720 HD. YOLO için daha çok detay
//  - Aspect ratio 4:3 → 16:9 (1280x720 ile uyumlu)
//  - WebcamPreview boyutu 200 → 280
//
// FAZ 2 (Mayıs 2026):
//  - Tablet ve kulaklık WebcamPreview status case'leri
//
// FAZ 2 v2 (Mayıs 2026):
//  - Laptop tespiti eklendi (OIV7 "Laptop" sınıfı, class_id=304)
//  - Ses analizi status göstergesi (audio_anomaly)
//  - Yüz kalitesi uyarısı (face_quality)
//
// FAZ 4:
//  - WebcamPreview alt bandında eşleşme yüzdesi ve eşik bilgisi

import { useEffect, useRef, useState, useCallback } from "react";
import { Box, Typography } from "@mui/material";
import VideocamRoundedIcon from "@mui/icons-material/VideocamRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import SmartphoneRoundedIcon from "@mui/icons-material/SmartphoneRounded";
import TabletMacRoundedIcon from "@mui/icons-material/TabletMacRounded";
import HeadphonesRoundedIcon from "@mui/icons-material/HeadphonesRounded";
import LaptopRoundedIcon from "@mui/icons-material/LaptopRounded";              // Faz 2 v2
import MicOffRoundedIcon from "@mui/icons-material/MicOffRounded";              // Faz 2 v2

import { analyzeSnapshot } from "./proctoringApi";

const DEFAULT_INTERVAL_MS = 10_000;
const FIRST_SHOT_DELAY_MS = 2_000;

const ANOMALY_PHONE_DETECTED      = "PHONE_DETECTED";
const ANOMALY_TABLET_DETECTED     = "TABLET_DETECTED";
const ANOMALY_LAPTOP_DETECTED     = "LAPTOP_DETECTED";        // Faz 2 v2
const ANOMALY_HEADPHONES_DETECTED = "HEADPHONES_DETECTED";

// ──────────────────────────────────────────────────────────────────────────
// useWebcamSnapshot
// ──────────────────────────────────────────────────────────────────────────
export function useWebcamSnapshot(sessionId, options = {}) {
  const {
    intervalMs = DEFAULT_INTERVAL_MS,
    onResult,
    onError,
    videoElementRef,
  } = options;

  const [latestResult, setLatestResult] = useState(null);
  const [lastError, setLastError] = useState(null);
  const [isRunning, setIsRunning] = useState(false);

  const ownedVideoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const intervalRef = useRef(null);
  const firstShotTimerRef = useRef(null);
  const inFlightRef = useRef(false);

  const onResultRef = useRef(onResult);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const videoRef = videoElementRef ?? ownedVideoRef;

  function getOrCreateCanvas() {
    if (!canvasRef.current) {
      canvasRef.current = document.createElement("canvas");
    }
    return canvasRef.current;
  }

  const captureAndSend = useCallback(async () => {
    if (!sessionId) return;
    if (inFlightRef.current) return;
    if (!videoRef.current) return;

    const v = videoRef.current;
    if (v.readyState < 2 || v.videoWidth === 0) return;

    inFlightRef.current = true;
    try {
      const c = getOrCreateCanvas();
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const ctx = c.getContext("2d");
      ctx.drawImage(v, 0, 0, c.width, c.height);

      const dataUrl = c.toDataURL("image/jpeg", 0.7);

      const result = await analyzeSnapshot({
        sessionId,
        liveImageBase64: dataUrl,
      });

      setLatestResult(result);
      setLastError(null);
      if (typeof onResultRef.current === "function") {
        try {
          onResultRef.current(result);
        } catch (cbErr) {
          console.warn("useWebcamSnapshot onResult callback threw:", cbErr);
        }
      }
    } catch (err) {
      console.error("Snapshot analyze failed:", err);
      setLastError(err);
      if (typeof onErrorRef.current === "function") {
        try {
          onErrorRef.current(err);
        } catch (cbErr) {
          console.warn("useWebcamSnapshot onError callback threw:", cbErr);
        }
      }
    } finally {
      inFlightRef.current = false;
    }
  }, [sessionId, videoRef]);

  useEffect(() => {
    if (!sessionId) return undefined;

    let cancelled = false;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width:  { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: "user",
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            /* autoplay policy */
          }
        }

        setIsRunning(true);

        firstShotTimerRef.current = setTimeout(() => {
          firstShotTimerRef.current = null;
          captureAndSend();
        }, FIRST_SHOT_DELAY_MS);

        intervalRef.current = setInterval(() => {
          captureAndSend();
        }, intervalMs);
      } catch (err) {
        console.error("Webcam getUserMedia failed:", err);
        setLastError(err);
        if (typeof onErrorRef.current === "function") {
          try {
            onErrorRef.current(err);
          } catch {
            /* yut */
          }
        }
      }
    })();

    return () => {
      cancelled = true;

      if (firstShotTimerRef.current) {
        clearTimeout(firstShotTimerRef.current);
        firstShotTimerRef.current = null;
      }
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      if (videoRef.current) {
        try {
          videoRef.current.srcObject = null;
        } catch {
          /* ignore */
        }
      }

      setIsRunning(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, intervalMs]);

  return {
    latestResult,
    lastError,
    isRunning,
    videoRef: ownedVideoRef,
  };
}

// ──────────────────────────────────────────────────────────────────────────
// WebcamPreview
// ──────────────────────────────────────────────────────────────────────────
export function WebcamPreview({ videoRef, result }) {
  const status = getStatusFromResult(result);

  return (
    <Box
      sx={{
        position: "fixed",
        top: 16,
        right: 16,
        zIndex: 1300,
        width: 280,
        bgcolor: "rgba(0,0,0,0.85)",
        borderRadius: 2,
        overflow: "hidden",
        border: `3px solid ${status.color}`,
        boxShadow: "0 6px 24px rgba(0,0,0,0.35)",
        transition: "border-color 200ms ease",
      }}
    >
      <Box
        sx={{
          position: "relative",
          width: "100%",
          aspectRatio: "16 / 9",
          bgcolor: "#000",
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
            transform: "scaleX(-1)",
          }}
        />

        <Box
          sx={{
            position: "absolute",
            top: 4,
            left: 4,
            display: "flex",
            alignItems: "center",
            gap: 0.5,
            bgcolor: "rgba(0,0,0,0.6)",
            color: status.color,
            px: 0.75,
            py: 0.25,
            borderRadius: 1,
            fontSize: "0.65rem",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          {status.icon}
          {status.label}
        </Box>
      </Box>

      <Box
        sx={{
          px: 1.2,
          py: 0.8,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 0.5,
          color: "rgba(255,255,255,0.85)",
          fontSize: "0.7rem",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
          <VideocamRoundedIcon sx={{ fontSize: 14 }} />
          <Typography variant="caption" sx={{ fontWeight: 600 }}>
            Gözetim aktif
          </Typography>
        </Box>

        {status.detail && (
          <Typography
            variant="caption"
            sx={{
              fontSize: "0.62rem",
              fontWeight: 600,
              color: status.color,
              textAlign: "right",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              maxWidth: "55%",
            }}
          >
            {status.detail}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

export function WebcamPreviewBound({ sessionId, intervalMs }) {
  const { latestResult } = useWebcamSnapshot(sessionId, { intervalMs });
  return <WebcamPreview videoRef={undefined} result={latestResult} />;
}

// ──────────────────────────────────────────────────────────────────────────
// Yardımcılar
// ──────────────────────────────────────────────────────────────────────────

function pct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return `%${Math.round(n * 100)}`;
}

function pctWithThreshold(score, threshold) {
  const s = pct(score);
  const t = pct(threshold);
  if (!s) return null;
  return t ? `${s} (eşik ${t})` : s;
}

// ──────────────────────────────────────────────────────────────────────────
// Status öncelik sırası
//
//   1. PHONE_DETECTED       (kırmızı)
//   2. TABLET_DETECTED      (kırmızı)
//   3. LAPTOP_DETECTED      (kırmızı)   ← Faz 2 v2 YENİ
//   4. FACE_MISSING         (sarı)
//   5. MULTI_FACE           (kırmızı)
//   6. IDENTITY_MISMATCH    (kırmızı)
//   7. AUDIO_MIC_OFF        (kırmızı)   ← Faz 2 v2 YENİ
//   8. HEADPHONES_DETECTED  (sarı)
//   9. FACE_QUALITY_LOW     (sarı)      ← Faz 2 v2 YENİ
//  10. NORMAL               (yeşil)
// ──────────────────────────────────────────────────────────────────────────
function getStatusFromResult(result) {
  if (!result) {
    return { label: "Bağlanıyor", color: "#9CA3AF", icon: null, detail: null };
  }

  // ─── Kırmızı tier ───

  if (hasAnomaly(result, ANOMALY_PHONE_DETECTED)) {
    return {
      label: "Telefon Tespit Edildi",
      color: "#EF4444",
      icon: <SmartphoneRoundedIcon sx={{ fontSize: 12 }} />,
      detail: pct(result.phoneConfidence) ? `güven ${pct(result.phoneConfidence)}` : null,
    };
  }

  if (hasAnomaly(result, ANOMALY_TABLET_DETECTED)) {
    return {
      label: "Tablet Tespit Edildi",
      color: "#EF4444",
      icon: <TabletMacRoundedIcon sx={{ fontSize: 12 }} />,
      detail: pct(result.tabletConfidence) ? `güven ${pct(result.tabletConfidence)}` : null,
    };
  }

  // Faz 2 v2 — Laptop
  if (hasAnomaly(result, ANOMALY_LAPTOP_DETECTED)) {
    return {
      label: "Laptop Tespit Edildi",
      color: "#EF4444",
      icon: <LaptopRoundedIcon sx={{ fontSize: 12 }} />,
      detail: pct(result.laptopConfidence) ? `güven ${pct(result.laptopConfidence)}` : null,
    };
  }

  if (!result.faceVisible) {
    return {
      label: "Yüz Yok",
      color: "#F59E0B",
      icon: <VisibilityOffRoundedIcon sx={{ fontSize: 12 }} />,
      detail: "kameraya yüzünüzü gösterin",
    };
  }
  if (result.faceCount > 1) {
    return {
      label: `${result.faceCount} Kişi`,
      color: "#EF4444",
      icon: <WarningAmberRoundedIcon sx={{ fontSize: 12 }} />,
      detail: "tek kişi olmalı",
    };
  }
  if (!result.identityMatch) {
    return {
      label: "Kimlik Uyumsuz",
      color: "#EF4444",
      icon: <WarningAmberRoundedIcon sx={{ fontSize: 12 }} />,
      detail: pctWithThreshold(result.identityScore, result.threshold),
    };
  }

  // Faz 2 v2 — Mikrofon kapalı
  if (result.audioAnomaly && result.audioAnomalyType === "mic_off") {
    return {
      label: "Mikrofon Kapalı",
      color: "#EF4444",
      icon: <MicOffRoundedIcon sx={{ fontSize: 12 }} />,
      detail: "mikrofonu açın",
    };
  }

  // ─── Sarı tier ───

  if (hasAnomaly(result, ANOMALY_HEADPHONES_DETECTED)) {
    return {
      label: "Kulaklık Tespit Edildi",
      color: "#F59E0B",
      icon: <HeadphonesRoundedIcon sx={{ fontSize: 12 }} />,
      detail: pct(result.headphonesConfidence) ? `güven ${pct(result.headphonesConfidence)}` : null,
    };
  }

  // Faz 2 v2 — Yüz kalitesi düşük
  if (result.faceQualityAcceptable === false) {
    const issues = result.faceQualityIssues || [];
    let issueText = "kalite düşük";
    if (issues.includes("blurry")) issueText = "bulanık görüntü";
    else if (issues.includes("too_dark")) issueText = "çok karanlık";
    else if (issues.includes("face_too_small")) issueText = "yüz çok uzak";

    return {
      label: "Görüntü Kalitesi",
      color: "#F59E0B",
      icon: <WarningAmberRoundedIcon sx={{ fontSize: 12 }} />,
      detail: issueText,
    };
  }

  // Faz 2 v3 — Baş pozisyonu / bakış yönü (gaze detection)
  // Telefon/kulaklık görünmese bile şüpheli bakış yönünü yakalar
  const gazeIssues = result.faceQualityIssues || [];
  if (gazeIssues.includes("looking_down")) {
    return {
      label: "Aşağı Bakıyor",
      color: "#F59E0B",
      icon: <WarningAmberRoundedIcon sx={{ fontSize: 12 }} />,
      detail: "telefon şüphesi",
    };
  }
  if (gazeIssues.includes("looking_away")) {
    return {
      label: "Yana Bakıyor",
      color: "#F59E0B",
      icon: <WarningAmberRoundedIcon sx={{ fontSize: 12 }} />,
      detail: "ikinci ekran şüphesi",
    };
  }

  // ─── Normal ───
  return {
    label: "Normal",
    color: "#10B981",
    icon: null,
    detail: pct(result.identityScore) ? `eşleşme ${pct(result.identityScore)}` : null,
  };
}

function hasAnomaly(result, type) {
  // Hem anomalies array hem de doğrudan field kontrolü
  if (Array.isArray(result?.anomalies) && result.anomalies.includes(type)) {
    return true;
  }
  // Doğrudan field kontrolü (yeni Python servisi bu formatı kullanıyor)
  if (type === ANOMALY_PHONE_DETECTED && result.phoneDetected) return true;
  if (type === ANOMALY_TABLET_DETECTED && result.tabletDetected) return true;
  if (type === ANOMALY_LAPTOP_DETECTED && result.laptopDetected) return true;
  if (type === ANOMALY_HEADPHONES_DETECTED && result.headphonesDetected) return true;
  return false;
}