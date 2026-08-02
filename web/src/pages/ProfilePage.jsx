// src/pages/ProfilePage.jsx
//
// HAFTA 8 GÜNCELLEMELERİ:
//   - useTranslation hook'u — tüm metinler i18n key'leriyle
//   - ROLE_META ve FACE_STATUS_META'dan label kaldırıldı (t() ile çekiliyor)
//   - Stats grid'leri kendi useTranslation hook'larını kullanır
//   - Stats null gelse de grid render olur, değerler "-" gösterir (graceful)

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Box,
  Typography,
  Stack,
  Avatar,
  Chip,
  TextField,
  Button,
  Alert,
  CircularProgress,
  Grid,
  Divider,
  InputAdornment,
  IconButton,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import AccountCircleRoundedIcon from "@mui/icons-material/AccountCircleRounded";
import VerifiedUserRoundedIcon from "@mui/icons-material/VerifiedUserRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";

// Stats kartları için icon'lar
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import FaceRoundedIcon from "@mui/icons-material/FaceRounded";
import KeyRoundedIcon from "@mui/icons-material/KeyRounded";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import MenuBookRoundedIcon from "@mui/icons-material/MenuBookRounded";
import PlayCircleOutlineRoundedIcon from "@mui/icons-material/PlayCircleOutlineRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import HourglassEmptyRoundedIcon from "@mui/icons-material/HourglassEmptyRounded";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";

import { api } from "../api/http";

const ACCENT = {
  navy: "#0B1F3A",
  amber: "#E8A020",
  success: "#1A7F5A",
  danger: "#C0392B",
  info: "#1565C0",
  purple: "#8b5cf6",
};

// Sadece görsel meta — label'lar t() ile çekiliyor
const ROLE_META = {
  ADMIN:   { color: "#10b981" },
  TEACHER: { color: "#3b82f6" },
  STUDENT: { color: "#8b5cf6" },
  GUEST:   { color: "#6b7280" },
};

const FACE_STATUS_META = {
  APPROVED: { color: "#10b981", icon: <CheckCircleOutlineRoundedIcon /> },
  PENDING:  { color: "#E8A020", icon: <HourglassEmptyRoundedIcon /> },
  REJECTED: { color: "#C0392B", icon: <CancelOutlinedIcon /> },
  NONE:     { color: "#6b7280", icon: <FaceRoundedIcon /> },
};

function getInitials(name) {
  if (!name) return "?";
  const parts = String(name).split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

// ════════════════════════════════════════════════════════════════
// Stats kartı — generic
// ════════════════════════════════════════════════════════════════
function StatCard({ icon, label, value, color, isDark, subtitle }) {
  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        borderRadius: "14px",
        border: `1.5px solid ${alpha(color || ACCENT.navy, 0.25)}`,
        p: 2.5,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 0.8,
        boxShadow: isDark
          ? `0 2px 12px ${alpha("#000", 0.3)}`
          : `0 2px 10px ${alpha(color || ACCENT.navy, 0.08)}`,
        transition: "transform 0.18s, box-shadow 0.18s",
        "&:hover": {
          transform: "translateY(-2px)",
          boxShadow: isDark
            ? `0 4px 18px ${alpha("#000", 0.4)}`
            : `0 4px 14px ${alpha(color || ACCENT.navy, 0.15)}`,
        },
      }}
    >
      <Stack direction="row" alignItems="center" gap={1.2}>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: "10px",
            bgcolor: alpha(color || ACCENT.navy, isDark ? 0.2 : 0.1),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: color || ACCENT.navy,
            flexShrink: 0,
          }}
        >
          {icon}
        </Box>
        <Typography
          sx={{
            fontSize: "0.72rem",
            fontWeight: 700,
            color: "text.secondary",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            lineHeight: 1.3,
          }}
        >
          {label}
        </Typography>
      </Stack>
      <Typography
        sx={{
          fontSize: "1.85rem",
          fontWeight: 900,
          color: color || "text.primary",
          lineHeight: 1.1,
          mt: 0.3,
          overflowWrap: "anywhere",
        }}
      >
        {value ?? "-"}
      </Typography>
      {subtitle && (
        <Typography sx={{ fontSize: "0.74rem", color: "text.disabled", lineHeight: 1.4 }}>
          {subtitle}
        </Typography>
      )}
    </Box>
  );
}

// ════════════════════════════════════════════════════════════════
// ROL-BAZLI STATS GRID'LERİ
// ════════════════════════════════════════════════════════════════

function AdminStatsGrid({ stats, isDark }) {
  const { t } = useTranslation();
  const breakdown = t("profile.stats.admin.totalUsersBreakdown", {
    admins: stats?.totalAdmins ?? 0,
    teachers: stats?.totalTeachers ?? 0,
    students: stats?.totalStudents ?? 0,
  });

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} sm={6} md={3}>
        <StatCard
          icon={<PeopleAltRoundedIcon />}
          label={t("profile.stats.admin.totalUsers")}
          value={stats?.totalUsers}
          subtitle={breakdown}
          color={ACCENT.info}
          isDark={isDark}
        />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <StatCard
          icon={<FaceRoundedIcon />}
          label={t("profile.stats.admin.pendingFaceEnrollments")}
          value={stats?.pendingFaceEnrollments}
          subtitle={t("profile.stats.admin.pendingFaceEnrollmentsDesc")}
          color={ACCENT.amber}
          isDark={isDark}
        />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <StatCard
          icon={<KeyRoundedIcon />}
          label={t("profile.stats.admin.pendingPasswordResets")}
          value={stats?.pendingPasswordResets}
          subtitle={t("profile.stats.admin.pendingPasswordResetsDesc")}
          color={ACCENT.danger}
          isDark={isDark}
        />
      </Grid>
      <Grid item xs={12} sm={6} md={3}>
        <StatCard
          icon={<AssignmentRoundedIcon />}
          label={t("profile.stats.admin.totalExams")}
          value={stats?.totalExams}
          subtitle={t("profile.stats.admin.totalExamsDesc")}
          color={ACCENT.success}
          isDark={isDark}
        />
      </Grid>
    </Grid>
  );
}

function TeacherStatsGrid({ stats, isDark }) {
  const { t } = useTranslation();
  return (
    <Grid container spacing={2}>
      <Grid item xs={12} sm={6} md={4}>
        <StatCard
          icon={<AssignmentRoundedIcon />}
          label={t("profile.stats.teacher.myExamsTotal")}
          value={stats?.myExamsTotal}
          subtitle={t("profile.stats.teacher.myExamsTotalDesc")}
          color={ACCENT.info}
          isDark={isDark}
        />
      </Grid>
      <Grid item xs={12} sm={6} md={4}>
        <StatCard
          icon={<PlayCircleOutlineRoundedIcon />}
          label={t("profile.stats.teacher.myExamsActive")}
          value={stats?.myExamsActive}
          subtitle={t("profile.stats.teacher.myExamsActiveDesc")}
          color={ACCENT.success}
          isDark={isDark}
        />
      </Grid>
      <Grid item xs={12} sm={6} md={4}>
        <StatCard
          icon={<MenuBookRoundedIcon />}
          label={t("profile.stats.teacher.myQuestionsTotal")}
          value={stats?.myQuestionsTotal}
          subtitle={t("profile.stats.teacher.myQuestionsTotalDesc")}
          color={ACCENT.amber}
          isDark={isDark}
        />
      </Grid>
    </Grid>
  );
}

function StudentStatsGrid({ stats, isDark }) {
  const { t } = useTranslation();
  const faceStatus = stats?.myFaceEnrollmentStatus || "NONE";
  const faceMeta = FACE_STATUS_META[faceStatus] || FACE_STATUS_META.NONE;
  const faceLabel = t(`profile.stats.student.faceStatus.${faceStatus}`,
    t("profile.stats.student.faceStatus.NONE"));

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} sm={4}>
        <StatCard
          icon={<SchoolRoundedIcon />}
          label={t("profile.stats.student.myAssignmentsTotal")}
          value={stats?.myAssignmentsTotal}
          subtitle={t("profile.stats.student.myAssignmentsTotalDesc")}
          color={ACCENT.info}
          isDark={isDark}
        />
      </Grid>
      <Grid item xs={12} sm={4}>
        <StatCard
          icon={<CheckCircleOutlineRoundedIcon />}
          label={t("profile.stats.student.myAssignmentsCompleted")}
          value={stats?.myAssignmentsCompleted}
          subtitle={t("profile.stats.student.myAssignmentsCompletedDesc")}
          color={ACCENT.success}
          isDark={isDark}
        />
      </Grid>
      <Grid item xs={12} sm={4}>
        <StatCard
          icon={faceMeta.icon}
          label={t("profile.stats.student.faceEnrollment")}
          value={faceLabel}
          subtitle={t("profile.stats.student.faceEnrollmentDesc")}
          color={faceMeta.color}
          isDark={isDark}
        />
      </Grid>
    </Grid>
  );
}

// ════════════════════════════════════════════════════════════════
// ANA COMPONENT
// ════════════════════════════════════════════════════════════════

export default function ProfilePage() {
  const nav = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { t } = useTranslation();

  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [meError, setMeError] = useState("");

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPwd, setShowPwd] = useState({ current: false, next: false, confirm: false });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // me yükleme
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setMeError("");
        const data = await api.get("/api/users/me");
        if (!mounted) return;
        setMe(data);
        try {
          localStorage.setItem("me", JSON.stringify(data));
        } catch {}
      } catch (e) {
        if (!mounted) return;
        try {
          const cached = localStorage.getItem("me");
          if (cached) setMe(JSON.parse(cached));
        } catch {}
        setMeError(e?.data?.message || e?.message || "Kullanıcı bilgisi yüklenemedi.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  // stats yükleme
  useEffect(() => {
    if (!me) return;
    let mounted = true;
    (async () => {
      try {
        setStatsLoading(true);
        const data = await api.get("/api/users/me/stats");
        if (mounted) setStats(data);
      } catch (e) {
        console.error("stats load failed:", e);
      } finally {
        if (mounted) setStatsLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [me]);

  function updateForm(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (submitError) setSubmitError("");
    if (submitSuccess) setSubmitSuccess(false);
  }

  function validateForm() {
    if (!form.currentPassword) return t("profile.changePassword.errors.currentRequired");
    if (!form.newPassword) return t("profile.changePassword.errors.newRequired");
    if (form.newPassword.length < 6) return t("profile.changePassword.errors.newShort");
    if (form.newPassword === form.currentPassword) return t("profile.changePassword.errors.newSameAsOld");
    if (form.confirmPassword !== form.newPassword) return t("profile.changePassword.errors.confirmMismatch");
    return null;
  }

  async function handleChangePassword(e) {
    e?.preventDefault?.();
    setSubmitError("");
    setSubmitSuccess(false);

    const vErr = validateForm();
    if (vErr) {
      setSubmitError(vErr);
      return;
    }

    try {
      setSubmitting(true);
      await api.post("/api/users/me/password", {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setSubmitSuccess(true);
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      setSubmitError(
        err?.data?.message ||
        err?.message ||
        t("profile.changePassword.errors.submitFailed")
      );
    } finally {
      setSubmitting(false);
    }
  }

  // ────── Loading ──────
  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 360 }}>
        <Stack alignItems="center" gap={1.5}>
          <CircularProgress />
          <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
            {t("profile.loading")}
          </Typography>
        </Stack>
      </Box>
    );
  }

  const role = me?.role || "GUEST";
  const roleMeta = ROLE_META[role] || ROLE_META.GUEST;
  const roleLabel = t(`roles.${role}`, t("roles.GUEST"));
  const isStudent = role === "STUDENT";

  // Hesap bilgileri satırları
  const accountRows = [];

  if (isStudent && me?.fullName) {
    accountRows.push({
      icon: <PersonRoundedIcon sx={{ fontSize: 18 }} />,
      label: t("profile.fields.fullName"),
      value: me.fullName,
    });
  }

  accountRows.push({
    icon: <AccountCircleRoundedIcon sx={{ fontSize: 18 }} />,
    label: t("profile.fields.username"),
    value: me?.username || "-",
    mono: isStudent,
  });

  if (isStudent && me?.studentNumber) {
    accountRows.push({
      icon: <BadgeRoundedIcon sx={{ fontSize: 18 }} />,
      label: t("profile.fields.studentNumber"),
      value: me.studentNumber,
      mono: true,
    });
  }

  accountRows.push({
    icon: <VerifiedUserRoundedIcon sx={{ fontSize: 18 }} />,
    label: t("profile.fields.role"),
    value: roleLabel,
    valueColor: roleMeta.color,
  });

  accountRows.push({
    icon: <BadgeRoundedIcon sx={{ fontSize: 18 }} />,
    label: t("profile.fields.userId"),
    value: me?.id ?? "-",
    mono: true,
  });

  return (
    <Box>
      {/* ═══ HERO HEADER ═══ */}
      <Box
        sx={{
          borderRadius: "16px",
          overflow: "hidden",
          mb: 3,
          boxShadow: isDark
            ? `0 4px 32px ${alpha("#000", 0.5)}`
            : `0 4px 28px ${alpha(ACCENT.navy, 0.12)}`,
        }}
      >
        <Box
          sx={{
            bgcolor: isDark ? alpha(ACCENT.navy, 0.95) : ACCENT.navy,
            px: { xs: 3, md: 5 },
            py: { xs: 3, md: 3.5 },
            position: "relative",
            overflow: "hidden",
          }}
        >
          <Box sx={{ position: "absolute", right: -60, top: -60, width: 240, height: 240, borderRadius: "50%", border: `1px solid ${alpha("#fff", 0.06)}`, pointerEvents: "none" }} />
          <Box sx={{ position: "absolute", right: 40, top: -100, width: 200, height: 200, borderRadius: "50%", border: `1px solid ${alpha("#fff", 0.04)}`, pointerEvents: "none" }} />
          <Box sx={{ position: "absolute", right: -20, bottom: -80, width: 180, height: 180, borderRadius: "50%", bgcolor: alpha(ACCENT.amber, 0.07), pointerEvents: "none" }} />

          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2.5}
            alignItems={{ xs: "flex-start", sm: "center" }}
            sx={{ position: "relative" }}
          >
            <Avatar
              sx={{
                width: 80,
                height: 80,
                bgcolor: roleMeta.color,
                fontSize: 28,
                fontWeight: 800,
                border: `3px solid ${alpha("#fff", 0.2)}`,
                boxShadow: `0 4px 16px ${alpha("#000", 0.3)}`,
              }}
            >
              {getInitials(me?.fullName || me?.username)}
            </Avatar>

            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography sx={{ color: alpha("#fff", 0.5), fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", mb: 0.5 }}>
                {t("profile.title")}
              </Typography>
              <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: { xs: "1.4rem", md: "1.7rem" }, lineHeight: 1.2, mb: 0.8 }}>
                {/* STUDENT için fullName öncelik, ADMIN/TEACHER için username */}
                {isStudent ? (me?.fullName || me?.username) : (me?.username || "-")}
              </Typography>
              <Stack direction="row" gap={1} flexWrap="wrap">
                <Chip
                  label={roleLabel}
                  size="small"
                  icon={<VerifiedUserRoundedIcon sx={{ color: "#fff !important", fontSize: 14 }} />}
                  sx={{
                    bgcolor: alpha(roleMeta.color, 0.35),
                    color: "#fff",
                    fontWeight: 700,
                    border: `1px solid ${alpha(roleMeta.color, 0.55)}`,
                  }}
                />
                {isStudent && me?.studentNumber && (
                  <Chip
                    label={`No: ${me.studentNumber}`}
                    size="small"
                    sx={{
                      bgcolor: alpha("#fff", 0.1),
                      color: alpha("#fff", 0.85),
                      fontWeight: 700,
                      fontFamily: "'DM Mono', monospace",
                      border: `1px solid ${alpha("#fff", 0.18)}`,
                    }}
                  />
                )}
                <Chip
                  label={`ID: ${me?.id ?? "-"}`}
                  size="small"
                  sx={{
                    bgcolor: alpha("#fff", 0.1),
                    color: alpha("#fff", 0.8),
                    fontWeight: 600,
                    fontFamily: "monospace",
                    border: `1px solid ${alpha("#fff", 0.15)}`,
                  }}
                />
              </Stack>
            </Box>

            <Button
              variant="outlined"
              startIcon={<SettingsRoundedIcon />}
              onClick={() => nav("/settings")}
              sx={{
                textTransform: "none",
                borderRadius: "10px",
                fontWeight: 700,
                borderColor: alpha("#fff", 0.28),
                color: alpha("#fff", 0.9),
                "&:hover": { borderColor: alpha("#fff", 0.55), bgcolor: alpha("#fff", 0.08) },
              }}
            >
              {t("profile.openSettings")}
            </Button>
          </Stack>
        </Box>
      </Box>

      {meError && (
        <Alert severity="warning" sx={{ borderRadius: 2, mb: 2 }} onClose={() => setMeError("")}>
          {meError}
        </Alert>
      )}

      {/* ═══ STATS KARTLARI ═══ */}
      <Box sx={{ mb: 3 }}>
        {statsLoading && !stats ? (
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              py: 4,
              borderRadius: "14px",
              border: `1.5px dashed ${theme.palette.divider}`,
              minHeight: 120,
            }}
          >
            <Stack alignItems="center" gap={1}>
              <CircularProgress size={24} />
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t("profile.stats.loading")}
              </Typography>
            </Stack>
          </Box>
        ) : role === "ADMIN" ? (
          <AdminStatsGrid stats={stats} isDark={isDark} />
        ) : role === "TEACHER" ? (
          <TeacherStatsGrid stats={stats} isDark={isDark} />
        ) : role === "STUDENT" ? (
          <StudentStatsGrid stats={stats} isDark={isDark} />
        ) : null}
      </Box>

      {/* ═══ HESAP BİLGİLERİ + ŞİFRE DEĞİŞTİR ═══ */}
      <Grid container spacing={2.5}>
        {/* Sol: Hesap Bilgileri */}
        <Grid item xs={12} md={5}>
          <Box
            sx={{
              bgcolor: "background.paper",
              borderRadius: "14px",
              border: `1.5px solid ${theme.palette.divider}`,
              overflow: "hidden",
              height: "100%",
              boxShadow: isDark
                ? `0 2px 12px ${alpha("#000", 0.3)}`
                : `0 2px 10px ${alpha(ACCENT.navy, 0.05)}`,
            }}
          >
            <Box
              sx={{
                px: 2.5,
                py: 1.8,
                borderBottom: `1.5px solid ${theme.palette.divider}`,
                bgcolor: isDark
                  ? alpha(theme.palette.background.paper, 0.6)
                  : alpha("#F8FAFC", 1),
                display: "flex",
                alignItems: "center",
                gap: 1.2,
              }}
            >
              <Box
                sx={{
                  width: 32, height: 32, borderRadius: "8px",
                  bgcolor: alpha(ACCENT.navy, isDark ? 0.2 : 0.12),
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: isDark ? "#fff" : ACCENT.navy,
                }}
              >
                <BadgeRoundedIcon sx={{ fontSize: 18 }} />
              </Box>
              <Typography sx={{ fontWeight: 800, fontSize: "0.92rem" }}>
                {t("profile.accountInfo")}
              </Typography>
            </Box>

            <Box sx={{ p: 2.5 }}>
              {accountRows.map((row, idx, arr) => (
                <Box
                  key={row.label}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                    py: 1.5,
                    borderBottom: idx < arr.length - 1 ? `1px dashed ${theme.palette.divider}` : "none",
                  }}
                >
                  <Box
                    sx={{
                      width: 36, height: 36, borderRadius: "8px",
                      bgcolor: alpha(theme.palette.text.primary, isDark ? 0.08 : 0.04),
                      display: "flex", alignItems: "center", justifyContent: "center",
                      color: "text.secondary",
                      flexShrink: 0,
                    }}
                  >
                    {row.icon}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, color: "text.disabled", letterSpacing: "0.05em", textTransform: "uppercase" }}>
                      {row.label}
                    </Typography>
                    <Typography
                      sx={{
                        fontWeight: 700,
                        fontSize: "0.92rem",
                        color: row.valueColor || "text.primary",
                        mt: 0.2,
                        fontFamily: row.mono ? "'DM Mono', monospace" : undefined,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {row.value}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </Grid>

        {/* Sağ: Şifre Değiştir */}
        <Grid item xs={12} md={7}>
          <Box
            sx={{
              bgcolor: "background.paper",
              borderRadius: "14px",
              border: `1.5px solid ${theme.palette.divider}`,
              overflow: "hidden",
              height: "100%",
              boxShadow: isDark
                ? `0 2px 12px ${alpha("#000", 0.3)}`
                : `0 2px 10px ${alpha(ACCENT.navy, 0.05)}`,
            }}
          >
            <Box
              sx={{
                px: 2.5,
                py: 1.8,
                borderBottom: `1.5px solid ${theme.palette.divider}`,
                bgcolor: isDark
                  ? alpha(theme.palette.background.paper, 0.6)
                  : alpha("#F8FAFC", 1),
                display: "flex",
                alignItems: "center",
                gap: 1.2,
              }}
            >
              <Box
                sx={{
                  width: 32, height: 32, borderRadius: "8px",
                  bgcolor: alpha(ACCENT.amber, isDark ? 0.2 : 0.12),
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: ACCENT.amber,
                }}
              >
                <LockResetRoundedIcon sx={{ fontSize: 18 }} />
              </Box>
              <Box>
                <Typography sx={{ fontWeight: 800, fontSize: "0.92rem" }}>
                  {t("profile.changePassword.title")}
                </Typography>
                <Typography sx={{ fontSize: "0.74rem", color: "text.disabled", mt: 0.2 }}>
                  {t("profile.changePassword.subtitle")}
                </Typography>
              </Box>
            </Box>

            <Box component="form" onSubmit={handleChangePassword} sx={{ p: 2.5 }}>
              {submitSuccess && (
                <Alert
                  severity="success"
                  icon={<CheckCircleRoundedIcon />}
                  sx={{ mb: 2, borderRadius: 2 }}
                  onClose={() => setSubmitSuccess(false)}
                >
                  {t("profile.changePassword.success")}
                </Alert>
              )}

              {submitError && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setSubmitError("")}>
                  {submitError}
                </Alert>
              )}

              <Stack spacing={2}>
                <TextField
                  label={t("profile.changePassword.currentPassword")}
                  type={showPwd.current ? "text" : "password"}
                  value={form.currentPassword}
                  onChange={(e) => updateForm("currentPassword", e.target.value)}
                  fullWidth
                  size="medium"
                  autoComplete="current-password"
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={() => setShowPwd((p) => ({ ...p, current: !p.current }))}
                          edge="end"
                          size="small"
                        >
                          {showPwd.current ? <VisibilityOffRoundedIcon /> : <VisibilityRoundedIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2 } }}
                />

                <TextField
                  label={t("profile.changePassword.newPassword")}
                  type={showPwd.next ? "text" : "password"}
                  value={form.newPassword}
                  onChange={(e) => updateForm("newPassword", e.target.value)}
                  fullWidth
                  size="medium"
                  autoComplete="new-password"
                  helperText={t("profile.changePassword.newPasswordHelper")}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={() => setShowPwd((p) => ({ ...p, next: !p.next }))}
                          edge="end"
                          size="small"
                        >
                          {showPwd.next ? <VisibilityOffRoundedIcon /> : <VisibilityRoundedIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2 } }}
                />

                <TextField
                  label={t("profile.changePassword.newPasswordConfirm")}
                  type={showPwd.confirm ? "text" : "password"}
                  value={form.confirmPassword}
                  onChange={(e) => updateForm("confirmPassword", e.target.value)}
                  fullWidth
                  size="medium"
                  autoComplete="new-password"
                  error={
                    form.confirmPassword.length > 0 &&
                    form.confirmPassword !== form.newPassword
                  }
                  helperText={
                    form.confirmPassword.length > 0 && form.confirmPassword !== form.newPassword
                      ? t("profile.changePassword.errors.passwordMismatch")
                      : " "
                  }
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={() => setShowPwd((p) => ({ ...p, confirm: !p.confirm }))}
                          edge="end"
                          size="small"
                        >
                          {showPwd.confirm ? <VisibilityOffRoundedIcon /> : <VisibilityRoundedIcon />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2 } }}
                />

                <Divider sx={{ my: 0.5 }} />

                <Stack direction="row" gap={1.5} justifyContent="flex-end">
                  <Button
                    variant="text"
                    onClick={() => {
                      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
                      setSubmitError("");
                      setSubmitSuccess(false);
                    }}
                    disabled={submitting}
                    sx={{ textTransform: "none", borderRadius: 2, fontWeight: 700 }}
                  >
                    {t("profile.changePassword.clear")}
                  </Button>
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={submitting}
                    startIcon={submitting ? <CircularProgress size={16} sx={{ color: "inherit" }} /> : <LockResetRoundedIcon />}
                    sx={{
                      textTransform: "none",
                      borderRadius: 2,
                      fontWeight: 800,
                      px: 3,
                      bgcolor: ACCENT.navy,
                      "&:hover": { bgcolor: "#163256" },
                    }}
                  >
                    {submitting
                      ? t("profile.changePassword.submitting")
                      : t("profile.changePassword.submit")}
                  </Button>
                </Stack>
              </Stack>
            </Box>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}