// src/pages/AdminFaceEnrollments.jsx
//
// Admin yüz kayıt moderation paneli.
// Hafta 3 Adım 3 — 4 katmanlı identity binding'in 3. katmanı (manuel onay).
//
// FAZ 4 GÜNCELLEMELERİ (Mayıs 2026):
//   - Tüm hardcoded Türkçe metinler i18n'e taşındı (useTranslation + t())
//   - adminFaceEnrollments.* anahtarları tr.json + en.json'da tanımlı
//   - TABS array dinamik olarak useMemo + i18n.language ile çevriliyor
//   - Tarih formatı i18n.language'a göre locale-aware (utils/dateFormat)
//   - EnrollmentCard ve PhotoThumb alt komponentleri t prop'u alır
//
// DÜZELTME (12.05.2026): Önceki versiyonda API isimleri yanlıştı
//  - approveFaceEnrollment(item.id, null)  → approveEnrollment(item.id)
//  - rejectFaceEnrollment(id, note)        → rejectEnrollment(id, note)

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Box,
  Typography,
  Button,
  Paper,
  Alert,
  CircularProgress,
  Tabs,
  Tab,
  Chip,
  Stack,
  Card,
  CardContent,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Snackbar,
  IconButton,
  Tooltip,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import {
  listFaceEnrollments,
  approveEnrollment,
  rejectEnrollment,
  fetchPhotoBlobUrl,
} from "../api/adminFaceEnrollments";

import { fmtDateTime } from "../utils/dateFormat";

import AssignmentIndRoundedIcon from "@mui/icons-material/AssignmentIndRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import FaceRetouchingNaturalRoundedIcon from "@mui/icons-material/FaceRetouchingNaturalRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";

// Düşük benzerlik eşiği — UI'da sarı uyarı rozeti için
const LOW_SCORE_THRESHOLD = 0.45;

// Tab key → backend status filter mapping (stabil, dil-bağımsız)
const TAB_KEYS = ["PENDING", "APPROVED", "REJECTED", null];

export default function AdminFaceEnrollments() {
  const navigate = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { t, i18n } = useTranslation();

  // Tab labels — i18n.language değişince güncellenir
  const TAB_LABELS = useMemo(
    () => [
      t("adminFaceEnrollments.tabs.pending"),
      t("adminFaceEnrollments.tabs.approved"),
      t("adminFaceEnrollments.tabs.rejected"),
      t("adminFaceEnrollments.tabs.all"),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language]
  );

  const [tabIndex, setTabIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);

  // Reject dialog state'leri
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [rejectError, setRejectError] = useState("");

  // Snackbar
  const [snack, setSnack] = useState({
    open: false,
    severity: "success",
    text: "",
  });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const status = TAB_KEYS[tabIndex];
      const data = await listFaceEnrollments(status);
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(
        e?.data?.message ||
          e?.message ||
          t("adminFaceEnrollments.loadError")
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabIndex]);

  async function handleApprove(item) {
    try {
      await approveEnrollment(item.id);
      setSnack({
        open: true,
        severity: "success",
        text: t("adminFaceEnrollments.snack.approved", {
          username: item.username,
        }),
      });
      load();
    } catch (e) {
      setSnack({
        open: true,
        severity: "error",
        text:
          e?.data?.message ||
          e?.message ||
          t("adminFaceEnrollments.snack.approveError"),
      });
    }
  }

  function openRejectDialog(item) {
    setRejectTarget(item);
    setRejectNote("");
    setRejectError("");
  }

  async function confirmReject() {
    if (!rejectTarget) return;
    const trimmed = (rejectNote || "").trim();
    if (!trimmed) {
      setRejectError(t("adminFaceEnrollments.rejectDialog.reasonRequired"));
      return;
    }
    setRejectSubmitting(true);
    setRejectError("");
    try {
      await rejectEnrollment(rejectTarget.id, trimmed);
      setSnack({
        open: true,
        severity: "success",
        text: t("adminFaceEnrollments.snack.rejected", {
          username: rejectTarget.username,
        }),
      });
      setRejectTarget(null);
      setRejectNote("");
      load();
    } catch (e) {
      setSnack({
        open: true,
        severity: "error",
        text:
          e?.data?.message ||
          e?.message ||
          t("adminFaceEnrollments.snack.rejectError"),
      });
    } finally {
      setRejectSubmitting(false);
    }
  }

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", py: 4 }}>
      <Box sx={{ maxWidth: 1100, mx: "auto", px: 2 }}>
        <Button
          startIcon={<ArrowBackRoundedIcon />}
          onClick={() => navigate("/admin")}
          sx={{ mb: 2, textTransform: "none" }}
        >
          {t("adminFaceEnrollments.backToAdmin")}
        </Button>

        <Stack direction="row" alignItems="center" gap={1.5} mb={1}>
          <AssignmentIndRoundedIcon
            sx={{ color: "primary.main", fontSize: 32 }}
          />
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 800 }}>
              {t("adminFaceEnrollments.title")}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t("adminFaceEnrollments.subtitle")}
            </Typography>
          </Box>
          <Box sx={{ ml: "auto" }}>
            <Tooltip title={t("adminFaceEnrollments.refresh")}>
              <IconButton onClick={load} disabled={loading}>
                <RefreshRoundedIcon />
              </IconButton>
            </Tooltip>
          </Box>
        </Stack>

        <Paper
          elevation={0}
          sx={{
            mt: 2,
            borderRadius: 3,
            border: `1px solid ${theme.palette.divider}`,
          }}
        >
          <Tabs
            value={tabIndex}
            onChange={(_, v) => setTabIndex(v)}
            sx={{
              borderBottom: `1px solid ${theme.palette.divider}`,
              "& .MuiTab-root": { textTransform: "none", fontWeight: 600 },
            }}
            variant="scrollable"
            scrollButtons="auto"
          >
            {TAB_LABELS.map((label, idx) => (
              <Tab key={idx} label={label} />
            ))}
          </Tabs>

          <Box sx={{ p: 2 }}>
            {error && (
              <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }}>
                {error}
              </Alert>
            )}

            {loading ? (
              <Box sx={{ py: 6, display: "flex", justifyContent: "center" }}>
                <CircularProgress />
              </Box>
            ) : items.length === 0 ? (
              <Box
                sx={{
                  py: 6,
                  textAlign: "center",
                  color: "text.secondary",
                }}
              >
                <AssignmentIndRoundedIcon
                  sx={{ fontSize: 48, color: "text.disabled", mb: 1 }}
                />
                <Typography>{t("adminFaceEnrollments.empty")}</Typography>
              </Box>
            ) : (
              <Stack spacing={2}>
                {items.map((item) => (
                  <EnrollmentCard
                    key={item.id}
                    item={item}
                    onApprove={() => handleApprove(item)}
                    onReject={() => openRejectDialog(item)}
                    isDark={isDark}
                    theme={theme}
                    t={t}
                    locale={i18n.language}
                  />
                ))}
              </Stack>
            )}
          </Box>
        </Paper>
      </Box>

      {/* ====== REJECT DIALOG ====== */}
      <Dialog
        open={!!rejectTarget}
        onClose={() => !rejectSubmitting && setRejectTarget(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>
          {t("adminFaceEnrollments.rejectDialog.title")}
        </DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            <strong>{rejectTarget?.username}</strong>
            {t("adminFaceEnrollments.rejectDialog.descSuffix")}
          </Typography>
          <TextField
            label={t("adminFaceEnrollments.rejectDialog.reasonLabel")}
            placeholder={t(
              "adminFaceEnrollments.rejectDialog.reasonPlaceholder"
            )}
            value={rejectNote}
            onChange={(e) => {
              setRejectNote(e.target.value);
              if (rejectError) setRejectError("");
            }}
            multiline
            rows={3}
            fullWidth
            autoFocus
            disabled={rejectSubmitting}
            inputProps={{ maxLength: 500 }}
            helperText={`${rejectNote.length}/500`}
            error={!!rejectError}
          />
          {rejectError && (
            <Alert severity="error" sx={{ mt: 1, borderRadius: 2 }}>
              {rejectError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setRejectTarget(null)}
            disabled={rejectSubmitting}
            sx={{ textTransform: "none" }}
          >
            {t("adminFaceEnrollments.rejectDialog.cancel")}
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={confirmReject}
            disabled={rejectSubmitting}
            startIcon={
              rejectSubmitting ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <CloseRoundedIcon />
              )
            }
            sx={{ textTransform: "none" }}
          >
            {rejectSubmitting
              ? t("adminFaceEnrollments.rejectDialog.rejecting")
              : t("adminFaceEnrollments.rejectDialog.reject")}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ====== SNACKBAR ====== */}
      <Snackbar
        open={snack.open}
        autoHideDuration={4000}
        onClose={() => setSnack({ ...snack, open: false })}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity={snack.severity}
          onClose={() => setSnack({ ...snack, open: false })}
          sx={{ borderRadius: 2 }}
        >
          {snack.text}
        </Alert>
      </Snackbar>
    </Box>
  );
}

// ═════════════════════════════════════════════════════════════
// EnrollmentCard — tek bir kayıt kartı
// ═════════════════════════════════════════════════════════════
function EnrollmentCard({ item, onApprove, onReject, isDark, theme, t, locale }) {
  const isPending = item.status === "PENDING";
  const isApproved = item.status === "APPROVED";
  const isRejected = item.status === "REJECTED";

  const isLowScore =
    item.crossMatchScore != null && item.crossMatchScore < LOW_SCORE_THRESHOLD;
  const noScore = item.crossMatchScore == null;

  return (
    <Card
      elevation={0}
      sx={{
        borderRadius: 2,
        border: `1px solid ${theme.palette.divider}`,
        borderLeft: `4px solid ${
          isApproved
            ? theme.palette.success.main
            : isRejected
            ? theme.palette.error.main
            : theme.palette.warning.main
        }`,
      }}
    >
      <CardContent>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          alignItems="flex-start"
        >
          {/* Bilgiler */}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack
              direction="row"
              alignItems="center"
              gap={1}
              mb={0.5}
              flexWrap="wrap"
            >
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                {item.username}
              </Typography>
              <Chip
                size="small"
                label={item.status}
                color={
                  isApproved ? "success" : isRejected ? "error" : "warning"
                }
                icon={
                  isApproved ? (
                    <CheckCircleRoundedIcon />
                  ) : isRejected ? (
                    <CloseRoundedIcon />
                  ) : (
                    <HourglassTopRoundedIcon />
                  )
                }
              />
            </Stack>

            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {t("adminFaceEnrollments.card.userIdLabel")} {item.userId} •{" "}
              {t("adminFaceEnrollments.card.appliedLabel")}{" "}
              {item.enrolledAt ? fmtDateTime(item.enrolledAt, locale) : "—"}
            </Typography>

            <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mb: 1 }}>
              {noScore ? (
                <Chip
                  size="small"
                  icon={<WarningAmberRoundedIcon />}
                  label={t("adminFaceEnrollments.card.noScore")}
                  color="warning"
                  variant="outlined"
                />
              ) : (
                <Chip
                  size="small"
                  icon={
                    isLowScore ? (
                      <WarningAmberRoundedIcon />
                    ) : (
                      <CheckCircleRoundedIcon />
                    )
                  }
                  label={t("adminFaceEnrollments.card.score", {
                    score: (item.crossMatchScore * 100).toFixed(1),
                  })}
                  color={isLowScore ? "warning" : "success"}
                  variant={isLowScore ? "filled" : "outlined"}
                />
              )}
            </Stack>

            {isLowScore && (
              <Alert
                severity="warning"
                icon={<WarningAmberRoundedIcon />}
                sx={{ mb: 1, borderRadius: 1 }}
              >
                {t("adminFaceEnrollments.card.lowScoreWarning")}
              </Alert>
            )}

            {isRejected && item.moderationNote && (
              <Alert severity="error" sx={{ mb: 1, borderRadius: 1 }}>
                <strong>
                  {t("adminFaceEnrollments.card.rejectionReasonLabel")}
                </strong>{" "}
                {item.moderationNote}
              </Alert>
            )}

            {/* Aksiyon butonları sadece PENDING için */}
            {isPending && (
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button
                  variant="contained"
                  color="success"
                  size="small"
                  startIcon={<CheckCircleRoundedIcon />}
                  onClick={onApprove}
                  sx={{ textTransform: "none", borderRadius: 2 }}
                >
                  {t("adminFaceEnrollments.card.approve")}
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  size="small"
                  startIcon={<CloseRoundedIcon />}
                  onClick={onReject}
                  sx={{ textTransform: "none", borderRadius: 2 }}
                >
                  {t("adminFaceEnrollments.card.reject")}
                </Button>
              </Stack>
            )}
          </Box>

          {/* Fotolar */}
          <Stack direction="row" spacing={1}>
            <PhotoThumb
              enrollmentId={item.id}
              kind="id_card"
              available={item.hasIdCard}
              label={t("adminFaceEnrollments.photo.idCard")}
              icon={<BadgeRoundedIcon />}
              isDark={isDark}
              t={t}
            />
            <PhotoThumb
              enrollmentId={item.id}
              kind="selfie"
              available={item.hasSelfie}
              label={t("adminFaceEnrollments.photo.selfie")}
              icon={<FaceRetouchingNaturalRoundedIcon />}
              isDark={isDark}
              t={t}
            />
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}

// ═════════════════════════════════════════════════════════════
// PhotoThumb — JWT'li blob URL ile fetch + zoom dialog
// Unmount'ta URL.revokeObjectURL ile temizlik
// ═════════════════════════════════════════════════════════════
function PhotoThumb({ enrollmentId, kind, available, label, icon, isDark, t }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [err, setErr] = useState(false);
  const [zoom, setZoom] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let createdUrl = null;
    if (!available) return;
    (async () => {
      try {
        const url = await fetchPhotoBlobUrl(enrollmentId, kind);
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      } catch (e) {
        if (!cancelled) setErr(true);
      }
    })();
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [enrollmentId, kind, available]);

  return (
    <>
      <Box
        onClick={() => blobUrl && setZoom(true)}
        sx={{
          width: 140,
          height: 105,
          borderRadius: 1.5,
          overflow: "hidden",
          bgcolor: "action.hover",
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: blobUrl ? "zoom-in" : "default",
          border: (tt) => `1px solid ${tt.palette.divider}`,
        }}
      >
        {blobUrl ? (
          <img
            src={blobUrl}
            alt={label}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : err ? (
          <Stack alignItems="center" gap={0.5} sx={{ color: "error.main" }}>
            <WarningAmberRoundedIcon fontSize="small" />
            <Typography variant="caption">
              {t("adminFaceEnrollments.photo.loadFailed")}
            </Typography>
          </Stack>
        ) : !available ? (
          <Stack
            alignItems="center"
            gap={0.5}
            sx={{ color: "text.disabled" }}
          >
            {icon}
            <Typography variant="caption">
              {t("adminFaceEnrollments.photo.noPhoto")}
            </Typography>
          </Stack>
        ) : (
          <CircularProgress size={20} />
        )}
        <Box
          sx={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            bgcolor: (tt) => alpha(tt.palette.common.black, 0.6),
            color: "common.white",
            px: 0.5,
            py: 0.25,
            display: "flex",
            alignItems: "center",
            gap: 0.5,
          }}
        >
          {icon}
          <Typography variant="caption" sx={{ fontWeight: 700 }}>
            {label}
          </Typography>
        </Box>
      </Box>

      {/* Zoom dialog */}
      <Dialog
        open={zoom}
        onClose={() => setZoom(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center" }}>
          {icon}
          <Typography sx={{ ml: 1, fontWeight: 700 }}>{label}</Typography>
          <IconButton onClick={() => setZoom(false)} sx={{ ml: "auto" }}>
            <CloseRoundedIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {blobUrl && (
            <Box
              component="img"
              src={blobUrl}
              alt={label}
              sx={{
                width: "100%",
                maxHeight: "70vh",
                objectFit: "contain",
                borderRadius: 1,
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}