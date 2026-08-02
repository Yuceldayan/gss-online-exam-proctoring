// src/pages/ExamLobby.jsx
//
// Sınav öncesi hazırlık sayfası — 4 adım: KVKK → Cihaz → Kimlik → Başlat
// Bug review sonrası temizlenmiş tam sürüm.
//
// FAZ 4 GÜNCELLEMELERİ (Mayıs 2026):
//   - Tüm hardcoded Türkçe metinler i18n'e taşındı (useTranslation + t())
//   - examLobby.* anahtarları tr.json + en.json'da tanımlı
//   - Step labels artık dinamik olarak STEPS array'inden değil, t() ile çekiliyor
//   - Score interpolation: t("examLobby.identity.matchSuccess", { score: "85.2" })
//
// Düzeltilen başlıca sorunlar (önceki versiyonlarda):
//   1. startExam fail → fullscreen kilitli kalıyordu (catch'te exitFullscreen)
//   2. Enrollment API fail → sessizce devam ediyordu (retry ekranı)
//   3. handleRetakeSnapshot stream race + stale error (useEffect ile auto-attach)
//   4. handleCaptureAndVerify error path → preview/result temizlenmiyordu
//   5. 100ms magic timeout (useEffect'e çevrildi)
//   6. Çoklu monitör için açık confirm (sessizce geçmiyor)
//   7. Çift tıklama korumaları (submitting guard)
//   8. Identity score NaN safe-guard
//   9. setTimeout cleanup (700ms auto-advance)
//  10. Video readyState kontrol
//  11. Yanıltıcı fullscreen error mesajı düzeltildi
//  12. Yetersiz fullscreen API desteği handling
//  13. (FAZ 2) Kamera çözünürlüğü 1280x720'a yükseltildi (snapshot.jsx ile tutarlı)

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation, Trans } from "react-i18next";
import {
  Box,
  Typography,
  Button,
  Stepper,
  Step,
  StepLabel,
  Paper,
  Alert,
  CircularProgress,
  Checkbox,
  FormControlLabel,
  Stack,
  Chip,
  Tooltip,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import VideocamRoundedIcon from "@mui/icons-material/VideocamRounded";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import MonitorRoundedIcon from "@mui/icons-material/MonitorRounded";
import FaceRetouchingNaturalRoundedIcon from "@mui/icons-material/FaceRetouchingNaturalRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import { startExam } from "../api/examAssignments";
import { recordConsent, identityCheck } from "../api/proctoringLobby";
import { getFaceEnrollmentStatus } from "../api/faceEnrollment";

// ─────────────────────────────────────────────────────────────────────────────
// Sabitler
// ─────────────────────────────────────────────────────────────────────────────

// Rıza metni versiyonu — backend'de audit için kaydedilir.
const CONSENT_VERSION = "v1";

// Step index'leri — magic number kullanmayalım
const STEP_CONSENT = 0;
const STEP_DEVICES = 1;
const STEP_IDENTITY = 2;
const STEP_START = 3;

// Kimlik doğrulama başarılı olunca auto-advance gecikmesi (kullanıcı sonuç görsün)
const IDENTITY_SUCCESS_DELAY_MS = 700;

export default function ExamLobby() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { t, i18n } = useTranslation();

  // Step etiketleri — i18n'e bağlı olduğu için useMemo + i18n.language deps
  const STEPS = useMemo(
    () => [
      t("examLobby.steps.consent"),
      t("examLobby.steps.devices"),
      t("examLobby.steps.identity"),
      t("examLobby.steps.start"),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language]
  );

  // ───── Ana state ───────────────────────────────────────────────────────
  const [activeStep, setActiveStep] = useState(STEP_CONSENT);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Step 1 — Consent
  const [consentChecked, setConsentChecked] = useState(false);

  // Step 2 — Device checks
  const [deviceChecks, setDeviceChecks] = useState({
    cameraGranted: false,
    micGranted: false,
    fullscreenSupported: false,
    singleMonitor: null,
  });
  // Çoklu monitör tespit edilirse kullanıcı açıkça kabul etmeli
  const [monitorWarningAck, setMonitorWarningAck] = useState(false);
  const mediaStreamRef = useRef(null);

  // Step 3 — Identity
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [snapshotPreview, setSnapshotPreview] = useState(null);
  const [identityResult, setIdentityResult] = useState(null);

  // Auto-advance timer cleanup için
  const autoAdvanceTimerRef = useRef(null);

  // ───── Enrollment check state machine ──────────────────────────────────
  // "checking" → API çağrısı sürüyor, "ok" → APPROVED, "error" → API fail
  const [enrollmentStatus, setEnrollmentStatus] = useState("checking");
  const [enrollmentRetry, setEnrollmentRetry] = useState(0);

  // ════════════════════════════════════════════════════════════════════════
  // Effects
  // ════════════════════════════════════════════════════════════════════════

  // Unmount cleanup: stream + timer
  useEffect(() => {
    return () => {
      stopMediaStream();
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
  }, []);

  // Enrollment kontrolü — APPROVED olmayan kullanıcı sınava giremez
  useEffect(() => {
    let cancelled = false;
    setEnrollmentStatus("checking");
    setError("");

    (async () => {
      try {
        const status = await getFaceEnrollmentStatus();
        if (cancelled) return;

        const returnPath = `/exam/${examId}/lobby`;
        const returnParam = encodeURIComponent(returnPath);

        if (!status?.enrolled) {
          navigate(
            `/student/profile?return=${returnParam}&reason=not_enrolled`,
            { replace: true }
          );
          return;
        }
        if (status.status === "PENDING") {
          navigate(
            `/student/profile?return=${returnParam}&reason=pending`,
            { replace: true }
          );
          return;
        }
        if (status.status === "REJECTED") {
          navigate(
            `/student/profile?return=${returnParam}&reason=rejected`,
            { replace: true }
          );
          return;
        }
        // status === "APPROVED" → devam
        setEnrollmentStatus("ok");
      } catch (e) {
        if (cancelled) return;
        // API fail olursa lobby'ye geçirme; açık error + retry göster
        setEnrollmentStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
    // enrollmentRetry değişince effect tekrar tetiklenir (manuel retry için)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId, enrollmentRetry]);

  // Step 3 (Kimlik Doğrulama) açıkken VE snapshot yokken video stream'i otomatik bağla.
  // Bu, eski "setTimeout(handleAttachWebcamPreview, 100)" magic number'ı yerine geçer.
  // Aynı zamanda "Tekrar Çek"ten sonra videonun siyah kalmasını önler.
  useEffect(() => {
    if (activeStep !== STEP_IDENTITY) return;
    if (snapshotPreview) return; // preview gösterilirken video element render edilmiyor

    let cancelled = false;

    // DOM'un re-render etmesini bekle, sonra bağla
    const tid = setTimeout(async () => {
      if (cancelled) return;
      if (videoRef.current && mediaStreamRef.current) {
        videoRef.current.srcObject = mediaStreamRef.current;
        try {
          await videoRef.current.play();
        } catch {
          /* autoplay policy — sessizce yut */
        }
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(tid);
    };
  }, [activeStep, snapshotPreview]);

  // ════════════════════════════════════════════════════════════════════════
  // Helpers
  // ════════════════════════════════════════════════════════════════════════

  function stopMediaStream() {
    const stream = mediaStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    // Video element varsa srcObject'i de temizle
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        /* ignore */
      }
    }
  }

  function handleRetryEnrollmentCheck() {
    setEnrollmentRetry((r) => r + 1);
  }

  // ════════════════════════════════════════════════════════════════════════
  // STEP 1 — KVKK CONSENT
  // ════════════════════════════════════════════════════════════════════════
  async function handleAcceptConsent() {
    if (!consentChecked || submitting) return; // double-click guard
    setError("");
    setSubmitting(true);
    try {
      await recordConsent(examId, CONSENT_VERSION);
      setActiveStep(STEP_DEVICES);
    } catch (e) {
      setError(
        e?.data?.message ||
          e?.message ||
          t("examLobby.consent.saveError")
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // STEP 2 — DEVICE CHECKS
  // ════════════════════════════════════════════════════════════════════════
  async function handleRequestPermissions() {
    if (submitting) return; // double-click guard

    // Önceki stream varsa stop et (çift istek leak'ini önle)
    stopMediaStream();

    setError("");
    setSubmitting(true);
    try {
      // FAZ 2: Kamera çözünürlüğü 1280x720'a yükseltildi (snapshot.jsx ile tutarlı).
      // Python yüz tanıma servisi daha yüksek çözünürlükte daha kararlı eşleşme yapıyor.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width:  { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user",
        },
        audio: true,
      });
      mediaStreamRef.current = stream;

      const hasVideo = stream.getVideoTracks().length > 0;
      const hasAudio = stream.getAudioTracks().length > 0;

      const fsSupported =
        !!document.documentElement.requestFullscreen ||
        !!document.documentElement.webkitRequestFullscreen;

      let singleMonitor = null;
      try {
        if (window.screen && "isExtended" in window.screen) {
          singleMonitor = !window.screen.isExtended;
        }
      } catch {
        /* permission policy bazen blokluyor — yok say */
      }

      setDeviceChecks({
        cameraGranted: hasVideo,
        micGranted: hasAudio,
        fullscreenSupported: fsSupported,
        singleMonitor,
      });
      // Yeni device check'te monitör onayını sıfırla
      setMonitorWarningAck(false);
    } catch (e) {
      setError(t("examLobby.devices.permissionError"));
      stopMediaStream();
    } finally {
      setSubmitting(false);
    }
  }

  // singleMonitor=false ise kullanıcı açıkça onay vermeli
  function deviceChecksPassed() {
    const basicOk =
      deviceChecks.cameraGranted &&
      deviceChecks.micGranted &&
      deviceChecks.fullscreenSupported;
    if (!basicOk) return false;
    // Çoklu monitör tespit edildiyse onay şart
    if (deviceChecks.singleMonitor === false && !monitorWarningAck) {
      return false;
    }
    return true;
  }

  // ════════════════════════════════════════════════════════════════════════
  // STEP 3 — IDENTITY CHECK
  // ════════════════════════════════════════════════════════════════════════
  async function handleCaptureAndVerify() {
    if (submitting) return; // double-click guard
    if (!videoRef.current || !canvasRef.current) return;

    setError("");
    setSubmitting(true);

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;

      // Video stream hazır mı kontrol (readyState >= 2 = HAVE_CURRENT_DATA)
      if (video.readyState < 2 || !video.videoWidth) {
        throw new Error(t("examLobby.identity.cameraNotReady"));
      }

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      setSnapshotPreview(dataUrl);

      const result = await identityCheck(examId, dataUrl);
      setIdentityResult(result);

      if (result?.match) {
        // setTimeout'u ref'e ata ki cleanup edebilelim
        if (autoAdvanceTimerRef.current) {
          clearTimeout(autoAdvanceTimerRef.current);
        }
        autoAdvanceTimerRef.current = setTimeout(() => {
          autoAdvanceTimerRef.current = null;
          setActiveStep(STEP_START);
        }, IDENTITY_SUCCESS_DELAY_MS);
      }
    } catch (e) {
      setError(
        e?.data?.message ||
          e?.message ||
          t("examLobby.identity.verifyError")
      );
      // Hata durumunda preview ve result'ı temizle — kullanıcı tekrar deneyebilsin
      setSnapshotPreview(null);
      setIdentityResult(null);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetakeSnapshot() {
    if (submitting) return;
    // Stale error temizle — eski hata mesajı kullanıcıyı şaşırtmasın
    setError("");
    setSnapshotPreview(null);
    setIdentityResult(null);
    // Video reattach useEffect tarafından otomatik yapılır (snapshotPreview null'a düştüğünde)
  }

  // ════════════════════════════════════════════════════════════════════════
  // STEP 4 — START EXAM
  // ════════════════════════════════════════════════════════════════════════
  async function handleStartExam() {
    if (submitting) return; // double-click guard
    setError("");
    setSubmitting(true);

    let fullscreenEntered = false;

    try {
      // 1) Fullscreen'e geç (user activation taze)
      try {
        if (typeof document.documentElement.requestFullscreen === "function") {
          await document.documentElement.requestFullscreen();
          fullscreenEntered = !!document.fullscreenElement;
        } else {
          // Fullscreen API yok — kullanıcıya net söyle, devam etme.
          throw new Error(t("examLobby.start.fullscreenNotSupported"));
        }
      } catch (fsErr) {
        // Daha açık ve doğru mesaj
        setError(
          fsErr?.message || t("examLobby.start.fullscreenError")
        );
        setSubmitting(false);
        return;
      }

      // 2) Backend'e exam'i başlat sinyali
      await startExam(examId);

      // 3) Stream'i kapat ve sınav sayfasına geç
      stopMediaStream();
      navigate(`/exam/${examId}`, { replace: true });
    } catch (e) {
      // Fullscreen'e geçildi ama startExam başarısız oldu → kullanıcıyı kilitleme
      if (fullscreenEntered && document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          /* ignore */
        }
      }
      setError(
        e?.data?.message || e?.message || t("examLobby.start.startError")
      );
      setSubmitting(false);
      return;
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════════════════════════════════════

  // ── Enrollment yükleniyor
  if (enrollmentStatus === "checking") {
    return (
      <Box
        sx={{
          minHeight: "60vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          gap: 2,
        }}
      >
        <CircularProgress />
        <Typography color="text.secondary">
          {t("examLobby.enrollment.checking")}
        </Typography>
      </Box>
    );
  }

  // ── Enrollment API başarısız — açık retry ekranı
  if (enrollmentStatus === "error") {
    return (
      <Box sx={{ minHeight: "60vh", py: 4 }}>
        <Box sx={{ maxWidth: 560, mx: "auto", px: 2 }}>
          <Paper
            elevation={0}
            sx={{
              p: { xs: 3, md: 4 },
              borderRadius: 3,
              border: `1px solid ${theme.palette.divider}`,
              textAlign: "center",
            }}
          >
            <ErrorOutlineRoundedIcon
              sx={{ fontSize: 56, color: "warning.main", mb: 1 }}
            />
            <Typography variant="h6" sx={{ fontWeight: 800, mb: 1 }}>
              {t("examLobby.enrollment.errorTitle")}
            </Typography>
            <Typography color="text.secondary" sx={{ mb: 3 }}>
              {t("examLobby.enrollment.errorDesc")}
            </Typography>

            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1.5}
              justifyContent="center"
            >
              <Button
                variant="contained"
                onClick={handleRetryEnrollmentCheck}
                startIcon={<RefreshRoundedIcon />}
                sx={{ textTransform: "none", borderRadius: 2 }}
              >
                {t("examLobby.enrollment.retry")}
              </Button>
              <Button
                variant="outlined"
                onClick={() => navigate("/student/exams")}
                startIcon={<ArrowBackRoundedIcon />}
                sx={{ textTransform: "none", borderRadius: 2 }}
              >
                {t("examLobby.backToExams")}
              </Button>
            </Stack>
          </Paper>
        </Box>
      </Box>
    );
  }

  // ── Normal lobby render (enrollment ok)
  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", py: 4 }}>
      <Box sx={{ maxWidth: 760, mx: "auto", px: 2 }}>
        <Button
          startIcon={<ArrowBackRoundedIcon />}
          onClick={() => navigate("/student/exams")}
          sx={{ mb: 2, textTransform: "none" }}
        >
          {t("examLobby.backToExams")}
        </Button>

        <Paper
          elevation={0}
          sx={{
            p: { xs: 2, md: 4 },
            borderRadius: 3,
            border: `1px solid ${theme.palette.divider}`,
          }}
        >
          <Stack direction="row" alignItems="center" gap={1.5} mb={1}>
            <ShieldOutlinedIcon sx={{ color: "primary.main" }} />
            <Typography variant="h5" sx={{ fontWeight: 800 }}>
              {t("examLobby.title")}
            </Typography>
          </Stack>
          <Typography color="text.secondary" sx={{ mb: 3 }}>
            {t("examLobby.intro")}
          </Typography>

          <Stepper activeStep={activeStep} alternativeLabel sx={{ mb: 4 }}>
            {STEPS.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {error && (
            <Alert
              severity="error"
              sx={{ mb: 2, borderRadius: 2 }}
              onClose={() => setError("")}
            >
              {error}
            </Alert>
          )}

          {/* ============ STEP 1 — CONSENT ============ */}
          {activeStep === STEP_CONSENT && (
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
                {t("examLobby.consent.title")}
              </Typography>
              <Paper
                variant="outlined"
                sx={{
                  p: 2,
                  maxHeight: 320,
                  overflowY: "auto",
                  bgcolor: alpha(theme.palette.text.primary, isDark ? 0.05 : 0.02),
                  borderRadius: 2,
                  lineHeight: 1.7,
                  fontSize: "0.9rem",
                  color: "text.secondary",
                  mb: 2,
                }}
              >
                <Typography sx={{ fontWeight: 700, mb: 1, color: "text.primary" }}>
                  {t("examLobby.consent.asDataSubject")}
                </Typography>
                <Typography sx={{ mb: 1.5 }}>
                  {t("examLobby.consent.intro")}
                </Typography>
                <ul style={{ marginTop: 0, paddingLeft: 20 }}>
                  <li>{t("examLobby.consent.dataPoints.webcam")}</li>
                  <li>{t("examLobby.consent.dataPoints.mic")}</li>
                  <li>{t("examLobby.consent.dataPoints.browser")}</li>
                  <li>{t("examLobby.consent.dataPoints.network")}</li>
                  <li>{t("examLobby.consent.dataPoints.face")}</li>
                </ul>
                <Typography sx={{ mb: 1.5 }}>
                  {t("examLobby.consent.policyPrefix")}
                  <strong>{t("examLobby.consent.policyEmphasis")}</strong>
                  {t("examLobby.consent.policySuffix")}
                </Typography>
                <Typography sx={{ color: "warning.main", fontWeight: 700 }}>
                  {t("examLobby.consent.warning")}
                </Typography>
              </Paper>

              <FormControlLabel
                control={
                  <Checkbox
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                  />
                }
                label={t("examLobby.consent.checkbox")}
              />

              <Box sx={{ mt: 2, display: "flex", justifyContent: "flex-end" }}>
                <Button
                  variant="contained"
                  onClick={handleAcceptConsent}
                  disabled={!consentChecked || submitting}
                  sx={{ textTransform: "none", borderRadius: 2, px: 3 }}
                >
                  {submitting
                    ? t("examLobby.consent.saving")
                    : t("examLobby.consent.next")}
                </Button>
              </Box>
            </Box>
          )}

          {/* ============ STEP 2 — DEVICE ============ */}
          {activeStep === STEP_DEVICES && (
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
                {t("examLobby.devices.title")}
              </Typography>

              <Stack spacing={1.5} sx={{ mb: 3 }}>
                <DeviceRow
                  icon={<VideocamRoundedIcon />}
                  label={t("examLobby.devices.camera")}
                  ok={deviceChecks.cameraGranted}
                  t={t}
                />
                <DeviceRow
                  icon={<MicRoundedIcon />}
                  label={t("examLobby.devices.mic")}
                  ok={deviceChecks.micGranted}
                  t={t}
                />
                <DeviceRow
                  icon={<MonitorRoundedIcon />}
                  label={t("examLobby.devices.fullscreen")}
                  ok={deviceChecks.fullscreenSupported}
                  t={t}
                />
                <DeviceRow
                  icon={<MonitorRoundedIcon />}
                  label={
                    deviceChecks.singleMonitor === false
                      ? t("examLobby.devices.multiMonitor")
                      : t("examLobby.devices.singleMonitor")
                  }
                  ok={deviceChecks.singleMonitor !== false}
                  warning={deviceChecks.singleMonitor === false}
                  t={t}
                />
              </Stack>

              {/* Çoklu monitör onay checkbox'ı */}
              {deviceChecks.singleMonitor === false &&
                deviceChecks.cameraGranted &&
                deviceChecks.micGranted &&
                deviceChecks.fullscreenSupported && (
                  <Alert
                    severity="warning"
                    sx={{ mb: 2, borderRadius: 2 }}
                  >
                    <FormControlLabel
                      sx={{ alignItems: "flex-start", m: 0 }}
                      control={
                        <Checkbox
                          checked={monitorWarningAck}
                          onChange={(e) => setMonitorWarningAck(e.target.checked)}
                          sx={{ pt: 0 }}
                        />
                      }
                      label={
                        <Typography sx={{ fontSize: "0.88rem", lineHeight: 1.5 }}>
                          {t("examLobby.devices.monitorAck")}
                        </Typography>
                      }
                    />
                  </Alert>
                )}

              {!deviceChecks.cameraGranted ||
              !deviceChecks.micGranted ||
              !deviceChecks.fullscreenSupported ? (
                <Button
                  fullWidth
                  variant="contained"
                  onClick={handleRequestPermissions}
                  disabled={submitting}
                  startIcon={<VideocamRoundedIcon />}
                  sx={{ textTransform: "none", borderRadius: 2, py: 1.2 }}
                >
                  {submitting
                    ? t("examLobby.devices.requesting")
                    : t("examLobby.devices.grantPermission")}
                </Button>
              ) : (
                <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                  <Button
                    variant="contained"
                    onClick={() => setActiveStep(STEP_IDENTITY)}
                    disabled={!deviceChecksPassed() || submitting}
                    sx={{ textTransform: "none", borderRadius: 2, px: 3 }}
                  >
                    {t("examLobby.devices.next")}
                  </Button>
                </Box>
              )}
            </Box>
          )}

          {/* ============ STEP 3 — IDENTITY ============ */}
          {activeStep === STEP_IDENTITY && (
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
                {t("examLobby.identity.title")}
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                {t("examLobby.identity.instruction")}
              </Typography>

              <Box
                sx={{
                  position: "relative",
                  borderRadius: 2,
                  overflow: "hidden",
                  bgcolor: "#000",
                  aspectRatio: "16 / 9",
                  mb: 2,
                }}
              >
                {!snapshotPreview ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <img
                    src={snapshotPreview}
                    alt="snapshot"
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                )}

                {!snapshotPreview && (
                  <Box
                    sx={{
                      position: "absolute",
                      top: "15%",
                      left: "30%",
                      width: "40%",
                      height: "60%",
                      border: "3px dashed rgba(255,255,255,0.6)",
                      borderRadius: "50%",
                      pointerEvents: "none",
                    }}
                  />
                )}
              </Box>
              <canvas ref={canvasRef} style={{ display: "none" }} />

              {identityResult && (
                <Alert
                  severity={identityResult.match ? "success" : "error"}
                  icon={
                    identityResult.match ? (
                      <CheckCircleRoundedIcon />
                    ) : (
                      <ErrorOutlineRoundedIcon />
                    )
                  }
                  sx={{ mb: 2, borderRadius: 2 }}
                >
                  {identityResult.match
                    ? t("examLobby.identity.matchSuccess", {
                        score: ((identityResult.score ?? 0) * 100).toFixed(1),
                      })
                    : t("examLobby.identity.matchFailed", {
                        reason:
                          identityResult.reason ||
                          t("examLobby.identity.unknownReason"),
                      })}
                </Alert>
              )}

              <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end" }}>
                {snapshotPreview && !identityResult?.match && (
                  <Button
                    variant="outlined"
                    onClick={handleRetakeSnapshot}
                    disabled={submitting}
                    sx={{ textTransform: "none", borderRadius: 2 }}
                  >
                    {t("examLobby.identity.retake")}
                  </Button>
                )}
                {!snapshotPreview && (
                  <Button
                    variant="contained"
                    startIcon={<FaceRetouchingNaturalRoundedIcon />}
                    onClick={handleCaptureAndVerify}
                    disabled={submitting}
                    sx={{ textTransform: "none", borderRadius: 2, px: 3 }}
                  >
                    {submitting
                      ? t("examLobby.identity.verifying")
                      : t("examLobby.identity.capture")}
                  </Button>
                )}
              </Box>
            </Box>
          )}

          {/* ============ STEP 4 — START ============ */}
          {activeStep === STEP_START && (
            <Box sx={{ textAlign: "center", py: 2 }}>
              <CheckCircleRoundedIcon
                sx={{ fontSize: 64, color: "success.main", mb: 1 }}
              />
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
                {t("examLobby.start.title")}
              </Typography>
              <Typography color="text.secondary" sx={{ mb: 3 }}>
                {t("examLobby.start.intro")}
              </Typography>

              <Stack
                direction="row"
                spacing={1}
                justifyContent="center"
                sx={{ mb: 3, flexWrap: "wrap", gap: 1 }}
              >
                <Chip
                  icon={<CheckCircleRoundedIcon />}
                  label={t("examLobby.start.chips.consent")}
                  color="success"
                  size="small"
                />
                <Chip
                  icon={<CheckCircleRoundedIcon />}
                  label={t("examLobby.start.chips.devices")}
                  color="success"
                  size="small"
                />
                <Chip
                  icon={<CheckCircleRoundedIcon />}
                  label={t("examLobby.start.chips.identity")}
                  color="success"
                  size="small"
                />
              </Stack>

              <Button
                variant="contained"
                size="large"
                onClick={handleStartExam}
                disabled={submitting}
                startIcon={
                  submitting ? (
                    <CircularProgress size={18} color="inherit" />
                  ) : (
                    <PlayArrowRoundedIcon />
                  )
                }
                sx={{
                  textTransform: "none",
                  borderRadius: 2,
                  px: 5,
                  py: 1.4,
                  fontWeight: 700,
                  fontSize: "1rem",
                }}
              >
                {submitting
                  ? t("examLobby.start.starting")
                  : t("examLobby.start.startExam")}
              </Button>
            </Box>
          )}
        </Paper>
      </Box>
    </Box>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DeviceRow — cihaz kontrol satırı (Kamera/Mikrofon/Tam ekran/Monitör)
// ─────────────────────────────────────────────────────────────────────────────
function DeviceRow({ icon, label, ok, warning, t }) {
  const tooltipText = ok
    ? t("examLobby.devices.rowStatus.ok")
    : warning
    ? t("examLobby.devices.rowStatus.warning")
    : t("examLobby.devices.rowStatus.pending");

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        p: 1.5,
        borderRadius: 2,
        border: (tt) => `1px solid ${tt.palette.divider}`,
        bgcolor: (tt) =>
          ok && !warning
            ? alpha(tt.palette.success.main, 0.08)
            : warning
            ? alpha(tt.palette.warning.main, 0.1)
            : "background.paper",
      }}
    >
      <Box
        sx={{
          color:
            ok && !warning
              ? "success.main"
              : warning
              ? "warning.main"
              : "text.disabled",
          display: "flex",
        }}
      >
        {icon}
      </Box>
      <Typography sx={{ flex: 1, fontSize: "0.9rem" }}>{label}</Typography>
      <Tooltip title={tooltipText}>
        {ok && !warning ? (
          <CheckCircleRoundedIcon color="success" />
        ) : warning ? (
          <ErrorOutlineRoundedIcon color="warning" />
        ) : (
          <ErrorOutlineRoundedIcon sx={{ color: "text.disabled" }} />
        )}
      </Tooltip>
    </Box>
  );
}