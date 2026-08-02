// src/pages/StudentProfile.jsx
//
// Öğrencinin yüz kayıt akışı + şifre değiştirme sayfası.
//
// FAZ 4 GÜNCELLEMELERİ (Mayıs 2026):
//   - Tüm hardcoded Türkçe metinler i18n'e taşındı (useTranslation + t())
//   - studentProfile.* anahtarları tr.json + en.json'da tanımlı
//   - ENROLL_STEPS labels artık dile bağlı (useMemo + i18n.language)
//   - CameraBox ve PreviewCard alt komponentleri t prop'u alır
//
// FAZ 1 GÜNCELLEMESİ (kritik bug fix):
//   - Şifre değiştirme endpoint'i /api/users/me/password (önceki: /api/me/password)
//
// Önceki düzeltmeler (12.05.2026):
//   1. Adım geçişinde <video> srcObject kayboluyordu — useEffect[activeStep] ile re-attach
//   2. Adım 1'de "Çek" çalışmıyordu — <canvas> sadece adım 0'da mount'du, ortak alana taşındı

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Box,
  Typography,
  Button,
  Paper,
  Alert,
  CircularProgress,
  Stepper,
  Step,
  StepLabel,
  Stack,
  TextField,
  InputAdornment,
  IconButton,
  Chip,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";

import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import FaceRetouchingNaturalRoundedIcon from "@mui/icons-material/FaceRetouchingNaturalRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import CameraAltRoundedIcon from "@mui/icons-material/CameraAltRounded";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CloudUploadRoundedIcon from "@mui/icons-material/CloudUploadRounded";

import {
  getFaceEnrollmentStatus,
  uploadFaceEnrollment,
} from "../api/faceEnrollment";
import { api } from "../api/http";

export default function StudentProfile() {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const { t, i18n } = useTranslation();

  // Stepper labels — i18n.language değişince yeniden hesaplansın
  const ENROLL_STEPS = useMemo(
    () => [
      t("studentProfile.enrollment.steps.idCard"),
      t("studentProfile.enrollment.steps.selfie"),
      t("studentProfile.enrollment.steps.preview"),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language]
  );

  // ExamLobby'den dönen reason/return parametreleri
  const { reasonParam, returnParam } = useMemo(() => {
    const q = new URLSearchParams(location.search);
    return {
      reasonParam: q.get("reason"),
      returnParam: q.get("return"),
    };
  }, [location.search]);

  // ─────────────────────── State ────────────────────────────
  // Status state
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState("");
  const [enrollmentStatus, setEnrollmentStatus] = useState(null);

  // Stepper state
  const [enrollMode, setEnrollMode] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [idCardImage, setIdCardImage] = useState(null);
  const [selfieImage, setSelfieImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");

  // Camera
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  // Şifre Değiştirme
  const [pwdCurrent, setPwdCurrent] = useState("");
  const [pwdNew, setPwdNew] = useState("");
  const [pwdConfirm, setPwdConfirm] = useState("");
  const [pwdShow1, setPwdShow1] = useState(false);
  const [pwdShow2, setPwdShow2] = useState(false);
  const [pwdShow3, setPwdShow3] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdError, setPwdError] = useState("");
  const [pwdSuccess, setPwdSuccess] = useState("");

  // ─────────────────────── Effects ───────────────────────────
  // Load status
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await getFaceEnrollmentStatus();
        if (!cancelled) {
          setEnrollmentStatus(s);
          if (!s?.enrolled && reasonParam === "not_enrolled") {
            setEnrollMode(true);
          }
        }
      } catch (e) {
        if (!cancelled)
          setStatusError(
            e?.data?.message ||
              e?.message ||
              t("studentProfile.loadingStatus")
          );
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reasonParam]);

  // Cleanup on unmount
  useEffect(() => {
    return () => stopCamera();
  }, []);

  // Step değişiminde <video> srcObject re-attach (FIX 1)
  useEffect(() => {
    if (
      cameraOpen &&
      mediaStreamRef.current &&
      videoRef.current &&
      videoRef.current.srcObject !== mediaStreamRef.current
    ) {
      videoRef.current.srcObject = mediaStreamRef.current;
      videoRef.current.play().catch(() => {
        /* autoplay policy — kullanıcı etkileşimiyle çalışır */
      });
    }
  }, [activeStep, cameraOpen, idCardImage, selfieImage]);

  // ─────────────────────── Camera Helpers ────────────────────
  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false,
      });
      mediaStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          /* autoplay */
        }
      }
      setCameraOpen(true);
    } catch (e) {
      setSubmitError(
        t("studentProfile.enrollment.errors.cameraAccess") + (e?.message || "")
      );
    }
  }

  function stopCamera() {
    const stream = mediaStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    setCameraOpen(false);
  }

  function captureSnapshot() {
    if (!videoRef.current || !canvasRef.current) return null;
    const v = videoRef.current;
    const c = canvasRef.current;
    c.width = v.videoWidth || 640;
    c.height = v.videoHeight || 480;
    const ctx = c.getContext("2d");
    ctx.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.9);
  }

  // ─────────────────────── Stepper Handlers ──────────────────
  async function handleStartEnroll() {
    setEnrollMode(true);
    setActiveStep(0);
    setIdCardImage(null);
    setSelfieImage(null);
    setSubmitError("");
    setSubmitSuccess("");
    setTimeout(startCamera, 100);
  }

  function handleCancelEnroll() {
    stopCamera();
    setEnrollMode(false);
    setActiveStep(0);
    setIdCardImage(null);
    setSelfieImage(null);
    setSubmitError("");
  }

  function handleCaptureIdCard() {
    const dataUrl = captureSnapshot();
    if (dataUrl) setIdCardImage(dataUrl);
  }

  function handleCaptureSelfie() {
    const dataUrl = captureSnapshot();
    if (dataUrl) setSelfieImage(dataUrl);
  }

  function handleNextFromIdCard() {
    if (!idCardImage) return;
    setActiveStep(1);
  }

  function handleNextFromSelfie() {
    if (!selfieImage) return;
    stopCamera();
    setActiveStep(2);
  }

  function handleRetakeIdCard() {
    setIdCardImage(null);
    if (!cameraOpen) startCamera();
  }

  function handleRetakeSelfie() {
    setSelfieImage(null);
    if (!cameraOpen) startCamera();
  }

  function handleBackToIdCard() {
    setActiveStep(0);
    setSelfieImage(null);
    if (!cameraOpen) {
      setTimeout(startCamera, 100);
    }
  }

  function handleBackToSelfie() {
    setActiveStep(1);
    if (!cameraOpen) {
      setTimeout(startCamera, 100);
    }
  }

  async function handleSubmitEnrollment() {
    if (!idCardImage || !selfieImage) {
      setSubmitError(t("studentProfile.enrollment.errors.bothRequired"));
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    setSubmitSuccess("");
    try {
      const resp = await uploadFaceEnrollment(idCardImage, selfieImage);
      setSubmitSuccess(
        resp?.message || t("studentProfile.enrollment.successFallback")
      );
      const s = await getFaceEnrollmentStatus();
      setEnrollmentStatus(s);
      setEnrollMode(false);
      setActiveStep(0);
      setIdCardImage(null);
      setSelfieImage(null);
      stopCamera();
    } catch (e) {
      setSubmitError(
        e?.data?.message ||
          e?.message ||
          t("studentProfile.enrollment.errors.submitFailed")
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ─────────────────────── Password Change ───────────────────
  async function handleChangePassword() {
    setPwdError("");
    setPwdSuccess("");
    if (!pwdCurrent || !pwdNew || !pwdConfirm) {
      setPwdError(t("studentProfile.changePassword.errors.allFieldsRequired"));
      return;
    }
    if (pwdNew !== pwdConfirm) {
      setPwdError(t("studentProfile.changePassword.errors.mismatch"));
      return;
    }
    if (pwdNew.length < 6) {
      setPwdError(t("studentProfile.changePassword.errors.tooShort"));
      return;
    }
    setPwdLoading(true);
    try {
      // FAZ 1 FIX: endpoint /api/users/me/password (önceki: /api/me/password — 404 dönüyordu)
      await api.post("/api/users/me/password", {
        currentPassword: pwdCurrent,
        newPassword: pwdNew,
      });
      setPwdSuccess(t("studentProfile.changePassword.success"));
      setPwdCurrent("");
      setPwdNew("");
      setPwdConfirm("");
    } catch (e) {
      setPwdError(
        e?.data?.message ||
          e?.message ||
          t("studentProfile.changePassword.errors.submitFailed")
      );
    } finally {
      setPwdLoading(false);
    }
  }

  // ─────────────────────── StatusBanner (inline) ─────────────
  function StatusBanner() {
    if (reasonParam === "pending") {
      return (
        <Alert
          severity="warning"
          icon={<HourglassTopRoundedIcon />}
          sx={{ mb: 2, borderRadius: 2 }}
        >
          <Typography sx={{ fontWeight: 700 }}>
            {t("studentProfile.statusBanner.needApprovalTitle")}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {t("studentProfile.statusBanner.needApprovalDesc")}
          </Typography>
        </Alert>
      );
    }
    if (reasonParam === "rejected") {
      return (
        <Alert
          severity="error"
          icon={<ErrorOutlineRoundedIcon />}
          sx={{ mb: 2, borderRadius: 2 }}
        >
          <Typography sx={{ fontWeight: 700 }}>
            {t("studentProfile.statusBanner.rejectedTitle")}
          </Typography>
          {enrollmentStatus?.moderationNote && (
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              <strong>
                {t("studentProfile.statusBanner.rejectedReasonLabel")}
              </strong>{" "}
              {enrollmentStatus.moderationNote}
            </Typography>
          )}
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {t("studentProfile.statusBanner.rejectedRetryAgain")}
          </Typography>
        </Alert>
      );
    }
    if (reasonParam === "not_enrolled") {
      return (
        <Alert
          severity="info"
          icon={<BadgeRoundedIcon />}
          sx={{ mb: 2, borderRadius: 2 }}
        >
          <Typography sx={{ fontWeight: 700 }}>
            {t("studentProfile.statusBanner.notEnrolledTitle")}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {t("studentProfile.statusBanner.notEnrolledDesc")}
          </Typography>
        </Alert>
      );
    }

    if (!enrollmentStatus?.enrolled) {
      return (
        <Alert severity="info" sx={{ mb: 2, borderRadius: 2 }}>
          {t("studentProfile.statusBanner.noEnrollmentYet")}
        </Alert>
      );
    }
    if (enrollmentStatus.status === "APPROVED") {
      return (
        <Alert
          severity="success"
          icon={<CheckCircleRoundedIcon />}
          sx={{ mb: 2, borderRadius: 2 }}
        >
          <Typography sx={{ fontWeight: 700 }}>
            {t("studentProfile.statusBanner.approvedTitle")}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {t("studentProfile.statusBanner.approvedDesc")}
          </Typography>
        </Alert>
      );
    }
    if (enrollmentStatus.status === "PENDING") {
      return (
        <Alert
          severity="warning"
          icon={<HourglassTopRoundedIcon />}
          sx={{ mb: 2, borderRadius: 2 }}
        >
          <Typography sx={{ fontWeight: 700 }}>
            {t("studentProfile.statusBanner.pendingTitle")}
          </Typography>
          {enrollmentStatus.crossMatchScore != null && (
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              {t("studentProfile.statusBanner.pendingScoreLabel")}{" "}
              <strong>
                {(enrollmentStatus.crossMatchScore * 100).toFixed(1)}%
              </strong>
            </Typography>
          )}
        </Alert>
      );
    }
    if (enrollmentStatus.status === "REJECTED") {
      return (
        <Alert
          severity="error"
          icon={<ErrorOutlineRoundedIcon />}
          sx={{ mb: 2, borderRadius: 2 }}
        >
          <Typography sx={{ fontWeight: 700 }}>
            {t("studentProfile.statusBanner.rejectedTitle")}
          </Typography>
          {enrollmentStatus.moderationNote && (
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              <strong>
                {t("studentProfile.statusBanner.rejectedReasonLabel")}
              </strong>{" "}
              {enrollmentStatus.moderationNote}
            </Typography>
          )}
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {t("studentProfile.statusBanner.rejectedRetryDesc")}
          </Typography>
        </Alert>
      );
    }
    return null;
  }

  // ─────────────────────── Loading ───────────────────────────
  if (statusLoading) {
    return (
      <Box
        sx={{
          minHeight: "60vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  // ─────────────────────── RENDER ────────────────────────────
  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", py: 4 }}>
      <Box sx={{ maxWidth: 820, mx: "auto", px: 2 }}>
        <Stack direction="row" alignItems="center" gap={1.5} mb={3}>
          <ShieldOutlinedIcon sx={{ color: "primary.main", fontSize: 32 }} />
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 800 }}>
              {t("studentProfile.title")}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              {t("studentProfile.subtitle")}
            </Typography>
          </Box>
        </Stack>

        <StatusBanner />

        {statusError && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
            {statusError}
          </Alert>
        )}
        {submitSuccess && (
          <Alert
            severity="success"
            sx={{ mb: 2, borderRadius: 2 }}
            onClose={() => setSubmitSuccess("")}
            action={
              returnParam ? (
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => navigate(returnParam, { replace: true })}
                >
                  {t("studentProfile.goBack")}
                </Button>
              ) : null
            }
          >
            {submitSuccess}
          </Alert>
        )}

        {/* ═══════════ YÜZ KAYIT KARTI ═══════════ */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2, md: 3 },
            borderRadius: 3,
            border: `1px solid ${theme.palette.divider}`,
            mb: 3,
          }}
        >
          <Stack direction="row" alignItems="center" gap={1.5} mb={2}>
            <FaceRetouchingNaturalRoundedIcon color="primary" />
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {t("studentProfile.enrollment.sectionTitle")}
            </Typography>
            {enrollmentStatus?.status && (
              <Chip
                size="small"
                label={enrollmentStatus.status}
                color={
                  enrollmentStatus.status === "APPROVED"
                    ? "success"
                    : enrollmentStatus.status === "REJECTED"
                    ? "error"
                    : "warning"
                }
                sx={{ fontWeight: 700 }}
              />
            )}
          </Stack>

          {!enrollMode ? (
            <Box>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                {t("studentProfile.enrollment.introPrefix")}
                <strong>{t("studentProfile.enrollment.introIdCard")}</strong>
                {t("studentProfile.enrollment.introAnd")}
                <strong>{t("studentProfile.enrollment.introSelfie")}</strong>
                {t("studentProfile.enrollment.introSuffix")}
              </Typography>
              <Button
                variant="contained"
                startIcon={<CameraAltRoundedIcon />}
                onClick={handleStartEnroll}
                sx={{ textTransform: "none", borderRadius: 2, px: 3 }}
              >
                {enrollmentStatus?.enrolled
                  ? t("studentProfile.enrollment.startAgain")
                  : t("studentProfile.enrollment.startNew")}
              </Button>
            </Box>
          ) : (
            <Box>
              <Stepper activeStep={activeStep} alternativeLabel sx={{ mb: 3 }}>
                {ENROLL_STEPS.map((label) => (
                  <Step key={label}>
                    <StepLabel>{label}</StepLabel>
                  </Step>
                ))}
              </Stepper>

              {/* Canvas her zaman mount — adımlar arası kayıp olmasın */}
              <canvas ref={canvasRef} style={{ display: "none" }} />

              {submitError && (
                <Alert
                  severity="error"
                  sx={{ mb: 2, borderRadius: 2 }}
                  onClose={() => setSubmitError("")}
                >
                  {submitError}
                </Alert>
              )}

              {/* ─── STEP 0: ID CARD ─── */}
              {activeStep === 0 && (
                <Box>
                  <Typography sx={{ fontWeight: 700, mb: 1 }}>
                    {t("studentProfile.enrollment.stepIdCard.title")}
                  </Typography>
                  <Typography
                    color="text.secondary"
                    variant="body2"
                    sx={{ mb: 2 }}
                  >
                    {t("studentProfile.enrollment.stepIdCard.desc")}
                  </Typography>

                  <CameraBox
                    cameraOpen={cameraOpen}
                    capturedImage={idCardImage}
                    videoRef={videoRef}
                    overlay="rect"
                    t={t}
                  />

                  <Stack
                    direction="row"
                    spacing={1}
                    justifyContent="flex-end"
                    sx={{ mt: 2 }}
                  >
                    <Button
                      variant="outlined"
                      onClick={handleCancelEnroll}
                      sx={{ textTransform: "none", borderRadius: 2 }}
                    >
                      {t("studentProfile.enrollment.actions.cancel")}
                    </Button>
                    {!idCardImage && (
                      <Button
                        variant="contained"
                        startIcon={<CameraAltRoundedIcon />}
                        onClick={handleCaptureIdCard}
                        disabled={!cameraOpen}
                        sx={{ textTransform: "none", borderRadius: 2 }}
                      >
                        {t("studentProfile.enrollment.actions.capture")}
                      </Button>
                    )}
                    {idCardImage && (
                      <>
                        <Button
                          variant="outlined"
                          startIcon={<ReplayRoundedIcon />}
                          onClick={handleRetakeIdCard}
                          sx={{ textTransform: "none", borderRadius: 2 }}
                        >
                          {t("studentProfile.enrollment.actions.retake")}
                        </Button>
                        <Button
                          variant="contained"
                          endIcon={<ArrowForwardRoundedIcon />}
                          onClick={handleNextFromIdCard}
                          sx={{ textTransform: "none", borderRadius: 2 }}
                        >
                          {t("studentProfile.enrollment.actions.next")}
                        </Button>
                      </>
                    )}
                  </Stack>
                </Box>
              )}

              {/* ─── STEP 1: SELFIE ─── */}
              {activeStep === 1 && (
                <Box>
                  <Typography sx={{ fontWeight: 700, mb: 1 }}>
                    {t("studentProfile.enrollment.stepSelfie.title")}
                  </Typography>
                  <Typography
                    color="text.secondary"
                    variant="body2"
                    sx={{ mb: 2 }}
                  >
                    {t("studentProfile.enrollment.stepSelfie.desc")}
                  </Typography>

                  <CameraBox
                    cameraOpen={cameraOpen}
                    capturedImage={selfieImage}
                    videoRef={videoRef}
                    overlay="oval"
                    t={t}
                  />

                  <Stack
                    direction="row"
                    spacing={1}
                    justifyContent="flex-end"
                    sx={{ mt: 2 }}
                  >
                    <Button
                      variant="outlined"
                      startIcon={<ArrowBackRoundedIcon />}
                      onClick={handleBackToIdCard}
                      sx={{ textTransform: "none", borderRadius: 2 }}
                    >
                      {t("studentProfile.enrollment.actions.back")}
                    </Button>
                    {!selfieImage && (
                      <Button
                        variant="contained"
                        startIcon={<CameraAltRoundedIcon />}
                        onClick={handleCaptureSelfie}
                        disabled={!cameraOpen}
                        sx={{ textTransform: "none", borderRadius: 2 }}
                      >
                        {t("studentProfile.enrollment.actions.capture")}
                      </Button>
                    )}
                    {selfieImage && (
                      <>
                        <Button
                          variant="outlined"
                          startIcon={<ReplayRoundedIcon />}
                          onClick={handleRetakeSelfie}
                          sx={{ textTransform: "none", borderRadius: 2 }}
                        >
                          {t("studentProfile.enrollment.actions.retake")}
                        </Button>
                        <Button
                          variant="contained"
                          endIcon={<ArrowForwardRoundedIcon />}
                          onClick={handleNextFromSelfie}
                          sx={{ textTransform: "none", borderRadius: 2 }}
                        >
                          {t("studentProfile.enrollment.actions.next")}
                        </Button>
                      </>
                    )}
                  </Stack>
                </Box>
              )}

              {/* ─── STEP 2: PREVIEW & SUBMIT ─── */}
              {activeStep === 2 && (
                <Box>
                  <Typography sx={{ fontWeight: 700, mb: 2 }}>
                    {t("studentProfile.enrollment.stepPreview.title")}
                  </Typography>

                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={2}
                    sx={{ mb: 3 }}
                  >
                    <PreviewCard
                      title={t("studentProfile.enrollment.cards.idCardTitle")}
                      image={idCardImage}
                      icon={<BadgeRoundedIcon />}
                      noPhotoLabel={t("studentProfile.enrollment.cards.noPhoto")}
                    />
                    <PreviewCard
                      title={t("studentProfile.enrollment.cards.selfieTitle")}
                      image={selfieImage}
                      icon={<FaceRetouchingNaturalRoundedIcon />}
                      noPhotoLabel={t("studentProfile.enrollment.cards.noPhoto")}
                    />
                  </Stack>

                  <Alert severity="info" sx={{ mb: 2, borderRadius: 2 }}>
                    {t("studentProfile.enrollment.stepPreview.info")}
                  </Alert>

                  <Stack direction="row" spacing={1} justifyContent="flex-end">
                    <Button
                      variant="outlined"
                      startIcon={<ArrowBackRoundedIcon />}
                      onClick={handleBackToSelfie}
                      disabled={submitting}
                      sx={{ textTransform: "none", borderRadius: 2 }}
                    >
                      {t("studentProfile.enrollment.actions.back")}
                    </Button>
                    <Button
                      variant="contained"
                      startIcon={
                        submitting ? (
                          <CircularProgress size={18} color="inherit" />
                        ) : (
                          <CloudUploadRoundedIcon />
                        )
                      }
                      onClick={handleSubmitEnrollment}
                      disabled={submitting}
                      sx={{ textTransform: "none", borderRadius: 2, px: 3 }}
                    >
                      {submitting
                        ? t("studentProfile.enrollment.actions.submitting")
                        : t("studentProfile.enrollment.actions.submit")}
                    </Button>
                  </Stack>
                </Box>
              )}
            </Box>
          )}
        </Paper>

        {/* ═══════════ ŞİFRE DEĞİŞTİRME ═══════════ */}
        <Paper
          elevation={0}
          sx={{
            p: { xs: 2, md: 3 },
            borderRadius: 3,
            border: `1px solid ${theme.palette.divider}`,
          }}
        >
          <Stack direction="row" alignItems="center" gap={1.5} mb={2}>
            <LockResetRoundedIcon color="primary" />
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {t("studentProfile.changePassword.title")}
            </Typography>
          </Stack>

          {pwdError && (
            <Alert
              severity="error"
              sx={{ mb: 2, borderRadius: 2 }}
              onClose={() => setPwdError("")}
            >
              {pwdError}
            </Alert>
          )}
          {pwdSuccess && (
            <Alert
              severity="success"
              sx={{ mb: 2, borderRadius: 2 }}
              onClose={() => setPwdSuccess("")}
            >
              {pwdSuccess}
            </Alert>
          )}

          <Stack spacing={2} sx={{ maxWidth: 480 }}>
            <TextField
              label={t("studentProfile.changePassword.fields.current")}
              type={pwdShow1 ? "text" : "password"}
              value={pwdCurrent}
              onChange={(e) => setPwdCurrent(e.target.value)}
              fullWidth
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setPwdShow1((v) => !v)}
                      edge="end"
                    >
                      {pwdShow1 ? (
                        <VisibilityOffOutlinedIcon />
                      ) : (
                        <VisibilityOutlinedIcon />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              label={t("studentProfile.changePassword.fields.new")}
              type={pwdShow2 ? "text" : "password"}
              value={pwdNew}
              onChange={(e) => setPwdNew(e.target.value)}
              fullWidth
              helperText={t("studentProfile.changePassword.fields.newHelper")}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setPwdShow2((v) => !v)}
                      edge="end"
                    >
                      {pwdShow2 ? (
                        <VisibilityOffOutlinedIcon />
                      ) : (
                        <VisibilityOutlinedIcon />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              label={t("studentProfile.changePassword.fields.confirm")}
              type={pwdShow3 ? "text" : "password"}
              value={pwdConfirm}
              onChange={(e) => setPwdConfirm(e.target.value)}
              fullWidth
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      onClick={() => setPwdShow3((v) => !v)}
                      edge="end"
                    >
                      {pwdShow3 ? (
                        <VisibilityOffOutlinedIcon />
                      ) : (
                        <VisibilityOutlinedIcon />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <Box>
              <Button
                variant="contained"
                onClick={handleChangePassword}
                disabled={pwdLoading}
                startIcon={
                  pwdLoading ? (
                    <CircularProgress size={18} color="inherit" />
                  ) : (
                    <LockResetRoundedIcon />
                  )
                }
                sx={{ textTransform: "none", borderRadius: 2, px: 3 }}
              >
                {pwdLoading
                  ? t("studentProfile.changePassword.submitting")
                  : t("studentProfile.changePassword.submit")}
              </Button>
            </Box>
          </Stack>
        </Paper>
      </Box>
    </Box>
  );
}

// ═════════════════════════════════════════════════════════════
// CameraBox — kamera preview kutusu (oval/rect overlay ile)
// ═════════════════════════════════════════════════════════════
function CameraBox({ cameraOpen, capturedImage, videoRef, overlay, t }) {
  return (
    <Box
      sx={{
        position: "relative",
        borderRadius: 2,
        overflow: "hidden",
        bgcolor: "#000",
        aspectRatio: "4 / 3",
      }}
    >
      {!capturedImage ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: cameraOpen ? "block" : "none",
          }}
        />
      ) : (
        <img
          src={capturedImage}
          alt="captured"
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      )}

      {!cameraOpen && !capturedImage && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "rgba(255,255,255,0.6)",
            flexDirection: "column",
            gap: 1,
          }}
        >
          <CameraAltRoundedIcon sx={{ fontSize: 48 }} />
          <Typography variant="body2">
            {t("studentProfile.enrollment.cameraOff")}
          </Typography>
        </Box>
      )}

      {!capturedImage && cameraOpen && (
        <Box
          sx={{
            position: "absolute",
            top: overlay === "rect" ? "20%" : "12%",
            left: overlay === "rect" ? "15%" : "28%",
            width: overlay === "rect" ? "70%" : "44%",
            height: overlay === "rect" ? "60%" : "70%",
            border: "3px dashed rgba(255,255,255,0.7)",
            borderRadius: overlay === "rect" ? "12px" : "50%",
            pointerEvents: "none",
          }}
        />
      )}
    </Box>
  );
}

// ═════════════════════════════════════════════════════════════
// PreviewCard — önizleme adımındaki foto kartı
// ═════════════════════════════════════════════════════════════
function PreviewCard({ title, image, icon, noPhotoLabel }) {
  return (
    <Paper variant="outlined" sx={{ flex: 1, p: 1.5, borderRadius: 2 }}>
      <Stack direction="row" alignItems="center" gap={1} mb={1}>
        {icon}
        <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
      </Stack>
      {image ? (
        <Box
          component="img"
          src={image}
          alt={title}
          sx={{
            width: "100%",
            aspectRatio: "4 / 3",
            objectFit: "cover",
            borderRadius: 1,
          }}
        />
      ) : (
        <Box
          sx={{
            width: "100%",
            aspectRatio: "4 / 3",
            bgcolor: "action.hover",
            borderRadius: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "text.disabled",
          }}
        >
          {noPhotoLabel}
        </Box>
      )}
    </Paper>
  );
}