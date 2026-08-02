// src/pages/Dashboard.jsx
//
// HAFTA 8 REFACTOR:
//   - Hero'da fullName öncelik (yoksa username fallback) — her rol için
//   - "Sistem Bilgisi" ve "Son Durum" kartları kaldırıldı (kafa karıştırıcı)
//   - Quick action'lar rol-bazlı, doğru rotalara
//   - Tüm metinler i18n key'leriyle (TR/EN dinamik)
//   - Tarih formatı locale-aware (TR-tr ↔ en-US)
//   - Active/Upcoming/Past ↔ Aktif/Yaklaşan/Geçmiş otomatik çevrilir
//
// ✅ HAFTA 8 DRY REFACTOR (Bug #18+19):
//   - safeDate / pickXxx / getActionMode → utils/examHelpers.js
//   - fmt (locale-aware) → utils/dateFormat.js
//   - categorizedExams useMemo → categorizeAssignedExams() tek çağrı
//   - StudentExams.jsx aynı utils'leri kullanacak (DRY tamamlandı)

import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, clearToken } from "../api/http";

// ✅ HAFTA 8 — DRY refactor: paylaşılan helper'lar
import {
  getActionMode,
  categorizeAssignedExams,
} from "../utils/examHelpers";
import { fmt } from "../utils/dateFormat";

import {
  Box,
  Typography,
  Stack,
  Chip,
  Button,
  CircularProgress,
  Alert,
  IconButton,
  Tooltip,
  Grid,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import PersonIcon from "@mui/icons-material/Person";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import LibraryBooksRoundedIcon from "@mui/icons-material/LibraryBooksRounded";
import QuizRoundedIcon from "@mui/icons-material/QuizRounded";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import FaceRoundedIcon from "@mui/icons-material/FaceRounded";

// ─── Sabit vurgu renkleri ───────────────────────────────────────────
const ACCENT = {
  navy:    "#0B1F3A",
  amber:   "#E8A020",
  success: "#1A7F5A",
  warning: "#D97706",
  info:    "#1565C0",
  danger:  "#C0392B",
};

// ─── RoleBadge ──────────────────────────────────────────────────────
function RoleBadge({ role }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const colorMap = {
    ADMIN:   theme.palette.success.main,
    TEACHER: theme.palette.info.main,
    STUDENT: theme.palette.warning.main,
  };
  const color = colorMap[role] || theme.palette.text.disabled;
  const label = t(`roles.${role}`, t("roles.GUEST"));
  return (
    <Chip
      label={label}
      size="small"
      variant="outlined"
      sx={{
        fontWeight: 900,
        textTransform: "uppercase",
        borderWidth: 1,
        bgcolor: alpha(color, theme.palette.mode === "dark" ? 0.2 : 0.12),
        borderColor: alpha(color, 0.4),
        color: theme.palette.mode === "dark" ? "#fff" : color,
      }}
    />
  );
}

// ─── MiniStat ───────────────────────────────────────────────────────
function MiniStat({ label, value, icon }) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        flex: 1,
        minWidth: 200,
        px: 2.5, py: 2,
        borderRadius: "12px",
        border: `1.5px solid ${theme.palette.divider}`,
        bgcolor: theme.palette.background.paper,
        display: "flex", alignItems: "center", gap: 2,
      }}
    >
      <Box
        sx={{
          width: 42, height: 42, borderRadius: "10px",
          bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.18 : 0.08),
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "primary.main", flexShrink: 0,
        }}
      >
        {icon}
      </Box>
      <Box>
        <Typography sx={{ fontSize: "0.68rem", fontWeight: 700, color: "text.secondary", letterSpacing: "0.08em", textTransform: "uppercase" }}>
          {label}
        </Typography>
        <Typography sx={{ fontSize: "1.1rem", fontWeight: 800, color: "text.primary", lineHeight: 1.2 }}>
          {value}
        </Typography>
      </Box>
    </Box>
  );
}

// ─── ActionCard ─────────────────────────────────────────────────────
function ActionCard({ title, desc, icon, onClick, accent = "primary" }) {
  const theme = useTheme();
  const accentColor = theme.palette[accent]?.main || theme.palette.primary.main;

  return (
    <Box
      onClick={onClick}
      sx={{
        bgcolor: "background.paper",
        borderRadius: "14px",
        border: `1.5px solid ${theme.palette.divider}`,
        p: 2.5, cursor: "pointer", height: "100%",
        transition: "all 0.2s ease",
        "&:hover": {
          borderColor: accentColor,
          boxShadow: `0 6px 24px ${alpha(accentColor, theme.palette.mode === "dark" ? 0.22 : 0.14)}`,
          transform: "translateY(-3px)",
        },
      }}
    >
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1.5}>
        <Stack direction="row" gap={1.5} alignItems="center" sx={{ minWidth: 0 }}>
          <Box
            sx={{
              width: 50, height: 50, borderRadius: "12px",
              display: "flex", alignItems: "center", justifyContent: "center",
              bgcolor: alpha(accentColor, theme.palette.mode === "dark" ? 0.18 : 0.10),
              border: `1.5px solid ${alpha(accentColor, theme.palette.mode === "dark" ? 0.35 : 0.25)}`,
              color: accentColor, flex: "0 0 auto",
            }}
          >
            {icon}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, fontSize: "0.97rem", color: "text.primary", lineHeight: 1.2 }}>
              {title}
            </Typography>
            <Typography
              sx={{
                fontSize: "0.82rem", color: "text.secondary", mt: 0.4, lineHeight: 1.5,
                display: "-webkit-box", WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical", overflow: "hidden",
              }}
            >
              {desc}
            </Typography>
          </Box>
        </Stack>
        <Box
          sx={{
            width: 32, height: 32, borderRadius: "8px",
            border: `1.5px solid ${theme.palette.divider}`,
            display: "flex", alignItems: "center", justifyContent: "center",
            color: "text.disabled", flexShrink: 0,
          }}
        >
          <ArrowForwardRoundedIcon fontSize="small" />
        </Box>
      </Stack>
    </Box>
  );
}

// ─── SectionLabel ───────────────────────────────────────────────────
function SectionLabel({ children }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 2 }}>
      <Typography sx={{ fontWeight: 800, fontSize: "0.7rem", color: "text.disabled", letterSpacing: "0.12em", textTransform: "uppercase", flexShrink: 0 }}>
        {children}
      </Typography>
      <Box sx={{ flex: 1, height: "1px", bgcolor: "divider" }} />
    </Box>
  );
}

// ─── ColHeader ──────────────────────────────────────────────────────
function ColHeader({ icon, title, count, accent }) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        px: 2.5, py: 1.8,
        borderBottom: `1.5px solid ${theme.palette.divider}`,
        bgcolor: theme.palette.mode === "dark"
          ? alpha(theme.palette.background.paper, 0.6)
          : alpha("#F8FAFC", 1),
        display: "flex", alignItems: "center", gap: 1.5,
      }}
    >
      <Box
        sx={{
          width: 32, height: 32, borderRadius: "8px",
          bgcolor: alpha(accent, theme.palette.mode === "dark" ? 0.2 : 0.13),
          display: "flex", alignItems: "center", justifyContent: "center",
          color: accent,
        }}
      >
        {icon}
      </Box>
      <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary", flex: 1 }}>
        {title}
      </Typography>
      <Box
        sx={{
          px: 1.2, py: 0.2, borderRadius: "20px",
          bgcolor: alpha(accent, theme.palette.mode === "dark" ? 0.2 : 0.12),
          border: `1.5px solid ${alpha(accent, theme.palette.mode === "dark" ? 0.45 : 0.3)}`,
        }}
      >
        <Typography sx={{ fontWeight: 800, fontSize: "0.75rem", color: accent }}>
          {count}
        </Typography>
      </Box>
    </Box>
  );
}

// ─── ExamMiniCard ───────────────────────────────────────────────────
function ExamMiniCard({ x, type, onStart, isBusy }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { t, i18n } = useTranslation();

  const act = getActionMode(x.assignmentStatus);
  const actLabel = (isBusy && act.mode === "START")
    ? t("dashboard.studentExams.actions.starting")
    : t(`dashboard.studentExams.actions.${act.key}`);

  const stripeColor =
    type === "active"   ? ACCENT.success :
    type === "upcoming" ? ACCENT.warning :
    theme.palette.divider;

  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        borderRadius: "10px",
        border: `1.5px solid ${theme.palette.divider}`,
        overflow: "hidden",
        transition: "box-shadow 0.18s",
        "&:hover": { boxShadow: `0 3px 14px ${alpha(theme.palette.text.primary, isDark ? 0.18 : 0.08)}` },
      }}
    >
      <Box sx={{ height: 3, bgcolor: stripeColor }} />
      <Box sx={{ p: 1.8 }}>
        {type === "active" ? (
          <Stack direction="row" justifyContent="space-between" gap={1}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary", lineHeight: 1.3 }}>
                {x.title}
              </Typography>
              <Typography sx={{ fontSize: "0.74rem", color: "text.secondary", mt: 0.4 }}>
                {fmt(x.startAt, i18n.language)} → {fmt(x.endAt, i18n.language)}
              </Typography>
            </Box>
            <Button
              variant="contained"
              size="small"
              onClick={() => onStart(x.examId, x.assignmentStatus)}
              disabled={act.disabled || (act.mode === "START" && isBusy)}
              startIcon={<PlayArrowRoundedIcon />}
              sx={{
                textTransform: "none", borderRadius: "8px", fontWeight: 800,
                height: 36, flexShrink: 0, boxShadow: "none",
                bgcolor: isDark ? alpha(ACCENT.navy, 0.85) : ACCENT.navy,
                color: "#fff",
                "&:hover": { bgcolor: isDark ? alpha(ACCENT.navy, 0.65) : "#163256" },
                "&:disabled": { bgcolor: alpha(theme.palette.text.primary, 0.12), color: alpha(theme.palette.text.primary, 0.3) },
              }}
            >
              {actLabel}
            </Button>
          </Stack>
        ) : type === "upcoming" ? (
          <>
            <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary", lineHeight: 1.3 }}>
              {x.title}
            </Typography>
            <Typography sx={{ fontSize: "0.74rem", color: "text.secondary", mt: 0.4 }}>
              {t("dashboard.studentExams.fields.start")}: {fmt(x.startAt, i18n.language)}
            </Typography>
            <Button
              variant="outlined" size="small" disabled
              sx={{ mt: 1, textTransform: "none", borderRadius: "8px", fontWeight: 700, borderColor: "divider", color: "text.disabled" }}
            >
              {t("dashboard.studentExams.actions.waiting")}
            </Button>
          </>
        ) : (
          <>
            <Typography sx={{ fontWeight: 700, fontSize: "0.88rem", color: "text.primary", lineHeight: 1.3 }}>
              {x.title}
            </Typography>
            <Typography sx={{ fontSize: "0.74rem", color: "text.secondary", mt: 0.4 }}>
              {t("dashboard.studentExams.fields.end")}: {fmt(x.endAt, i18n.language)}
            </Typography>
          </>
        )}
      </Box>
    </Box>
  );
}

// ═══════════════════════════════════════════════════════════════════
// ANA BİLEŞEN
// ═══════════════════════════════════════════════════════════════════
export default function Dashboard() {
  const nav = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const examsRef = useRef(null);
  const { t, i18n } = useTranslation();

  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [assignedExams, setAssignedExams] = useState([]);
  const [loadingExams, setLoadingExams] = useState(false);
  const [examsError, setExamsError] = useState("");
  const [startingExamId] = useState(null);

  // ── Async logic (dokunulmadı) ────────────────────────────────────
  async function loadMe() {
    try {
      setLoading(true);
      const data = await api.get("/api/users/me");
      setMe(data);
    } catch (e) {
      clearToken();
      nav("/login", { replace: true });
    } finally {
      setLoading(false);
    }
  }

  async function loadAssignedExams() {
    try {
      setLoadingExams(true);
      setExamsError("");
      const data = await api.get("/api/me/assigned-exams");
      setAssignedExams(Array.isArray(data) ? data : []);
    } catch (e) {
      setExamsError(e?.data?.message || e?.message || t("dashboard.studentExams.loadError"));
      setAssignedExams([]);
    } finally {
      setLoadingExams(false);
    }
  }

  async function handleStartOrResumeExam(examId, assignmentStatus) {
    const act = getActionMode(assignmentStatus);
    if (act.disabled) return;
    if (act.mode === "RESUME") {
      nav(`/exam/${examId}`);
      return;
    }
    nav(`/exam/${examId}/lobby`);
  }

  useEffect(() => {
    loadMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const role = me?.role || "GUEST";

  useEffect(() => {
    if (role === "STUDENT") loadAssignedExams();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const scrollToExams = () => {
    if (!examsRef.current) return;
    examsRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // ✅ HAFTA 8 DRY: yerel mantık silindi, paylaşılan helper'ı çağırıyoruz.
  const categorizedExams = useMemo(
    () => categorizeAssignedExams(assignedExams),
    [assignedExams]
  );

  // ── Rol-bazlı quick actions ──────────────────────────────────────
  const quickActions = useMemo(() => {
    if (role === "ADMIN") return [
      {
        title: t("dashboard.quickActions.admin.panel.title"),
        desc:  t("dashboard.quickActions.admin.panel.desc"),
        icon: <AdminPanelSettingsIcon />,
        accent: "success",
        onClick: () => nav("/admin"),
      },
      {
        title: t("dashboard.quickActions.admin.faceEnrollments.title"),
        desc:  t("dashboard.quickActions.admin.faceEnrollments.desc"),
        icon: <FaceRoundedIcon />,
        accent: "warning",
        onClick: () => nav("/admin/face-enrollments"),
      },
    ];
    if (role === "TEACHER") return [
      {
        title: t("dashboard.quickActions.teacher.exams.title"),
        desc:  t("dashboard.quickActions.teacher.exams.desc"),
        icon: <QuizRoundedIcon />,
        accent: "info",
        onClick: () => nav("/teacher/exams"),
      },
      {
        title: t("dashboard.quickActions.teacher.questions.title"),
        desc:  t("dashboard.quickActions.teacher.questions.desc"),
        icon: <LibraryBooksRoundedIcon />,
        accent: "primary",
        onClick: () => nav("/teacher/questions"),
      },
      {
        title: t("dashboard.quickActions.teacher.assessments.title"),
        desc:  t("dashboard.quickActions.teacher.assessments.desc"),
        icon: <FactCheckRoundedIcon />,
        accent: "success",
        onClick: () => nav("/teacher/assessments"),
      },
    ];
    // STUDENT (veya bilinmeyen rol)
    return [
      {
        title: t("dashboard.quickActions.student.exams.title"),
        desc:  t("dashboard.quickActions.student.exams.desc"),
        icon: <QuizRoundedIcon />,
        accent: "warning",
        onClick: scrollToExams,
      },
      {
        title: t("dashboard.quickActions.student.faceEnrollment.title"),
        desc:  t("dashboard.quickActions.student.faceEnrollment.desc"),
        icon: <FaceRoundedIcon />,
        accent: "info",
        onClick: () => nav("/student/profile"),
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, nav, t, i18n.language]);

  function logout() {
    clearToken();
    localStorage.removeItem("me");
    nav("/login", { replace: true });
  }

  // ── Loading ─────────────────────────────────────────────────────
  if (loading) {
    return (
      <Box sx={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 2 }}>
        <CircularProgress color="primary" />
        <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
          {t("common.loading")}
        </Typography>
      </Box>
    );
  }
  if (!me) return null;

  // ── Display name: fullName öncelik, yoksa username ──────────────
  const displayName = me.fullName || me.username || "-";

  // ─── Render ─────────────────────────────────────────────────────
  return (
    <Box>
      {/* ═══ HERO ═══════════════════════════════════════════════════ */}
      <Box
        sx={{
          borderRadius: "16px", overflow: "hidden", mb: 3,
          boxShadow: isDark
            ? `0 4px 32px ${alpha("#000", 0.5)}`
            : `0 4px 28px ${alpha(ACCENT.navy, 0.12)}`,
        }}
      >
        <Box
          sx={{
            bgcolor: isDark ? alpha("#0B1F3A", 0.95) : ACCENT.navy,
            px: { xs: 3, md: 5 }, py: { xs: 3, md: 4 },
            position: "relative", overflow: "hidden",
          }}
        >
          <Box sx={{ position: "absolute", right: -60, top: -60, width: 280, height: 280, borderRadius: "50%", border: `1px solid ${alpha("#fff", 0.06)}`, pointerEvents: "none" }} />
          <Box sx={{ position: "absolute", right: 40, top: -100, width: 220, height: 220, borderRadius: "50%", border: `1px solid ${alpha("#fff", 0.04)}`, pointerEvents: "none" }} />
          <Box sx={{ position: "absolute", right: -20, bottom: -80, width: 200, height: 200, borderRadius: "50%", bgcolor: alpha(ACCENT.amber, 0.07), pointerEvents: "none" }} />

          <Stack
            direction={{ xs: "column", md: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", md: "center" }}
            gap={2}
            sx={{ position: "relative" }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ color: alpha("#fff", 0.45), fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", mb: 0.8 }}>
                {t("nav.appSubtitle")}
              </Typography>
              <Stack direction="row" gap={1} alignItems="center" sx={{ mb: 0.5, flexWrap: "wrap" }}>
                <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: { xs: "1.4rem", md: "1.8rem" }, lineHeight: 1.1 }}>
                  {t("dashboard.welcome")}, {displayName}
                </Typography>
                <RoleBadge role={me.role} />
              </Stack>
              <Stack direction="row" gap={1} alignItems="center" sx={{ mb: 1, flexWrap: "wrap" }}>
                {role === "STUDENT" && me?.studentNumber && (
                  <Chip
                    label={`${t("profile.fields.studentNumber")}: ${me.studentNumber}`}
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
              </Stack>
              <Typography sx={{ color: alpha("#fff", 0.5), fontSize: "0.85rem" }}>
                {t("dashboard.intro")}
              </Typography>
            </Box>

            <Stack direction="row" gap={1} alignItems="center">
              <Tooltip title={t("common.refresh")}>
                <IconButton
                  onClick={() => { loadMe(); if (role === "STUDENT") loadAssignedExams(); }}
                  sx={{
                    border: `1.5px solid ${alpha("#fff", 0.22)}`,
                    borderRadius: "10px",
                    color: alpha("#fff", 0.75),
                    "&:hover": { bgcolor: alpha("#fff", 0.1), color: "#fff" },
                  }}
                >
                  <RefreshRoundedIcon />
                </IconButton>
              </Tooltip>

              <Button
                variant="outlined"
                startIcon={<LogoutRoundedIcon />}
                onClick={logout}
                sx={{
                  textTransform: "none", borderRadius: "10px", fontWeight: 700, fontSize: "0.83rem",
                  borderColor: alpha("#fff", 0.28), color: alpha("#fff", 0.85), px: 2,
                  "&:hover": { borderColor: alpha("#fff", 0.55), bgcolor: alpha("#fff", 0.08) },
                }}
              >
                {t("nav.logout")}
              </Button>
            </Stack>
          </Stack>
        </Box>

        {/* Mini stats barı */}
        <Box
          sx={{
            bgcolor: "background.paper",
            borderTop: `3px solid ${ACCENT.amber}`,
            px: { xs: 2.5, md: 5 }, py: 2,
            display: "flex", gap: 1.5, flexWrap: "wrap",
          }}
        >
          <MiniStat
            label={t("dashboard.stats.session")}
            value={t("dashboard.stats.sessionActive")}
            icon={<FactCheckIcon fontSize="small" />}
          />
          <MiniStat
            label={t("dashboard.stats.role")}
            value={t(`roles.${role}`, t("roles.GUEST"))}
            icon={<PersonIcon fontSize="small" />}
          />
          {role === "STUDENT" && (
            <MiniStat
              label={t("dashboard.stats.activeExams")}
              value={t("dashboard.stats.activeExamsValue", { count: categorizedExams.active.length })}
              icon={<PlayArrowRoundedIcon fontSize="small" />}
            />
          )}
        </Box>
      </Box>

      {/* ═══ HIZLI AKSİYONLAR ═══════════════════════════════════════ */}
      <SectionLabel>{t("dashboard.quickActions.title")}</SectionLabel>
      <Grid container spacing={2} sx={{ mb: 3.5 }}>
        {quickActions.map((a) => (
          <Grid
            key={a.title}
            item
            xs={12}
            sm={6}
            md={12 / quickActions.length}
          >
            <ActionCard
              title={a.title}
              desc={a.desc}
              icon={a.icon}
              onClick={a.onClick}
              accent={a.accent}
            />
          </Grid>
        ))}
      </Grid>

      {/* ═══ STUDENT: SINAVLAR ══════════════════════════════════════ */}
      {role === "STUDENT" && (
        <Box ref={examsRef}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
            <SectionLabel>{t("dashboard.studentExams.title")}</SectionLabel>
            <Button
              variant="outlined" size="small"
              onClick={loadAssignedExams}
              startIcon={<RefreshRoundedIcon />}
              sx={{
                textTransform: "none", borderRadius: "8px", fontWeight: 700,
                fontSize: "0.78rem", mb: 2, borderColor: "divider", color: "text.secondary",
                "&:hover": { borderColor: "primary.main", color: "primary.main" },
              }}
            >
              {t("common.refresh")}
            </Button>
          </Stack>

          {examsError && <Alert severity="error" sx={{ mb: 1.5, borderRadius: "10px" }}>{examsError}</Alert>}

          {loadingExams ? (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 5, justifyContent: "center" }}>
              <CircularProgress size={20} color="primary" />
              <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
                {t("dashboard.studentExams.loading")}
              </Typography>
            </Box>
          ) : (
            <Grid container spacing={2} sx={{ mb: 3.5 }}>
              {[
                {
                  type: "active",
                  title: t("dashboard.studentExams.columns.active"),
                  empty: t("dashboard.studentExams.columns.emptyActive"),
                  accent: ACCENT.success,
                  icon: <PlayArrowRoundedIcon fontSize="small" />,
                  items: categorizedExams.active,
                },
                {
                  type: "upcoming",
                  title: t("dashboard.studentExams.columns.upcoming"),
                  empty: t("dashboard.studentExams.columns.emptyUpcoming"),
                  accent: ACCENT.warning,
                  icon: <ScheduleRoundedIcon fontSize="small" />,
                  items: categorizedExams.upcoming,
                },
                {
                  type: "past",
                  title: t("dashboard.studentExams.columns.past"),
                  empty: t("dashboard.studentExams.columns.emptyPast"),
                  accent: ACCENT.info,
                  icon: <DoneAllRoundedIcon fontSize="small" />,
                  items: categorizedExams.past,
                },
              ].map((col) => (
                <Grid key={col.type} item xs={12} md={4}>
                  <Box
                    sx={{
                      bgcolor: "background.paper",
                      borderRadius: "14px",
                      border: `1.5px solid ${theme.palette.divider}`,
                      overflow: "hidden",
                      boxShadow: isDark
                        ? `0 2px 12px ${alpha("#000", 0.35)}`
                        : `0 2px 10px ${alpha(ACCENT.navy, 0.05)}`,
                      height: "100%",
                    }}
                  >
                    <ColHeader icon={col.icon} title={col.title} count={col.items.length} accent={col.accent} />
                    <Box sx={{ p: 2 }}>
                      {col.items.length === 0 ? (
                        <Typography sx={{ color: "text.disabled", py: 3, textAlign: "center", fontSize: "0.85rem" }}>
                          {col.empty}
                        </Typography>
                      ) : (
                        <Stack gap={1.2}>
                          {col.items.map((x) => (
                            <ExamMiniCard
                              key={x.examId}
                              x={x}
                              type={col.type}
                              onStart={handleStartOrResumeExam}
                              isBusy={startingExamId === x.examId}
                            />
                          ))}
                        </Stack>
                      )}
                    </Box>
                  </Box>
                </Grid>
              ))}
            </Grid>
          )}
        </Box>
      )}
    </Box>
  );
}