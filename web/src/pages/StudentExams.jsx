// src/pages/StudentExams.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, clearToken } from "../api/http";
import {
  pickExamId,
  pickAssignmentStatus,
  categorizeAssignedExams,
} from "../utils/examHelpers";
import { fmtDateTime } from "../utils/dateFormat";

import {
  Box,
  Stack,
  Typography,
  Button,
  CircularProgress,
  Alert,
  Grid,
  Tooltip,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import RefreshRoundedIcon       from "@mui/icons-material/RefreshRounded";
import PlayArrowRoundedIcon     from "@mui/icons-material/PlayArrowRounded";
import ScheduleRoundedIcon      from "@mui/icons-material/ScheduleRounded";
import DoneAllRoundedIcon       from "@mui/icons-material/DoneAllRounded";
import ArrowBackRoundedIcon     from "@mui/icons-material/ArrowBackRounded";
import AccessTimeRoundedIcon    from "@mui/icons-material/AccessTimeRounded";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";

// ─── Sabit vurgu renkleri (tema bağımsız, kasıtlı marka renkleri) ─────────────
const ACCENT = {
  navy:    "#0B1F3A",
  navyLight: "#163256",
  amber:   "#E8A020",
  success: "#1A7F5A",
  warning: "#D97706",
  info:    "#1565C0",
  danger:  "#C0392B",
};

function assignmentBadge(status) {
  const s = String(status || "").toUpperCase();
  if (s === "STARTED")   return { label: "Devam Ediyor", color: ACCENT.warning, bgOpacity: 0.14, borderOpacity: 0.4 };
  if (s === "SUBMITTED") return { label: "Tamamlandı",   color: ACCENT.success, bgOpacity: 0.14, borderOpacity: 0.4 };
  if (s === "EXPIRED")   return { label: "Süresi Doldu", color: ACCENT.danger,  bgOpacity: 0.12, borderOpacity: 0.4 };
  return                        { label: "Atandı",       color: ACCENT.info,    bgOpacity: 0.12, borderOpacity: 0.3 };
}

// ─── StatBox ──────────────────────────────────────────────────────────────────
function StatBox({ label, value, color }) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        flex: 1, minWidth: 90,
        px: 2, py: 1.6,
        borderRadius: "10px",
        border: `1.5px solid ${color ? alpha(color, 0.35) : theme.palette.divider}`,
        bgcolor: color ? alpha(color, theme.palette.mode === "dark" ? 0.14 : 0.07) : "background.paper",
        textAlign: "center",
      }}
    >
      <Typography sx={{ fontSize: "1.6rem", fontWeight: 800, lineHeight: 1, color: color ?? "text.primary" }}>
        {value}
      </Typography>
      <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, color: "text.disabled", letterSpacing: "0.07em", textTransform: "uppercase", mt: 0.4 }}>
        {label}
      </Typography>
    </Box>
  );
}

// ─── ColumnHeader ─────────────────────────────────────────────────────────────
function ColumnHeader({ icon, title, count, accentColor }) {
  const theme  = useTheme();
  const isDark = theme.palette.mode === "dark";
  return (
    <Box
      sx={{
        px: 2.5, py: 1.8,
        display: "flex", alignItems: "center", gap: 1.5,
        borderBottom: `1.5px solid ${theme.palette.divider}`,
        bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
        borderRadius: "14px 14px 0 0",
      }}
    >
      <Box
        sx={{
          width: 34, height: 34, borderRadius: "9px",
          bgcolor: alpha(accentColor, isDark ? 0.2 : 0.14),
          display: "flex", alignItems: "center", justifyContent: "center",
          color: accentColor,
        }}
      >
        {icon}
      </Box>
      <Typography sx={{ fontWeight: 800, fontSize: "0.92rem", color: "text.primary", flex: 1 }}>
        {title}
      </Typography>
      <Box
        sx={{
          px: 1.4, py: 0.3, borderRadius: "20px",
          bgcolor: alpha(accentColor, isDark ? 0.2 : 0.14),
          border: `1.5px solid ${alpha(accentColor, isDark ? 0.45 : 0.3)}`,
        }}
      >
        <Typography sx={{ fontWeight: 800, fontSize: "0.78rem", color: accentColor }}>
          {count}
        </Typography>
      </Box>
    </Box>
  );
}

// ─── ActiveExamCard ───────────────────────────────────────────────────────────
function ActiveExamCard({ x, onGo, starting }) {
  const theme  = useTheme();
  const isDark = theme.palette.mode === "dark";
  const as     = String(x.assignmentStatus || "ASSIGNED").toUpperCase();
  const disabled = !["ASSIGNED", "STARTED"].includes(as);
  const label    = as === "STARTED" ? "Devam Et" : "Sınava Gir";
  const badge    = assignmentBadge(as);

  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        borderRadius: "10px",
        border: `1.5px solid ${theme.palette.divider}`,
        overflow: "hidden",
        transition: "box-shadow 0.2s",
        "&:hover": { boxShadow: isDark ? `0 4px 18px ${alpha("#000", 0.4)}` : `0 4px 18px ${alpha(ACCENT.navy, 0.1)}` },
      }}
    >
      <Box sx={{ height: 4, bgcolor: ACCENT.success }} />
      <Box sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 800, fontSize: "0.95rem", color: "text.primary", lineHeight: 1.3, mb: 0.8 }}>
          {x.title}
        </Typography>
        <Stack spacing={0.5} sx={{ mb: 1.4 }}>
          <Stack direction="row" alignItems="center" gap={0.8}>
            <CalendarTodayRoundedIcon sx={{ fontSize: 13, color: "text.disabled" }} />
            <Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>{fmtDateTime(x.startAt)} → {fmtDateTime(x.endAt)}</Typography>
          </Stack>
          {x.durationMinutes && (
            <Stack direction="row" alignItems="center" gap={0.8}>
              <AccessTimeRoundedIcon sx={{ fontSize: 13, color: "text.disabled" }} />
              <Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>{x.durationMinutes} dakika</Typography>
            </Stack>
          )}
        </Stack>
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap">
          <Box
            sx={{
              px: 1.2, py: 0.4, borderRadius: "6px",
              bgcolor: alpha(badge.color, isDark ? badge.bgOpacity * 1.4 : badge.bgOpacity),
              border: `1.5px solid ${alpha(badge.color, badge.borderOpacity)}`,
            }}
          >
            <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: badge.color }}>{badge.label}</Typography>
          </Box>
          <Button
            variant="contained" size="small"
            onClick={() => onGo(x)}
            disabled={disabled || starting}
            startIcon={<PlayArrowRoundedIcon sx={{ fontSize: 15 }} />}
            sx={{
              textTransform: "none", borderRadius: "8px", fontWeight: 800, fontSize: "0.8rem", px: 2, py: 0.8,
              bgcolor: isDark ? alpha(ACCENT.navy, 0.85) : ACCENT.navy,
              color: "#fff", boxShadow: "none",
              "&:hover": { bgcolor: isDark ? alpha(ACCENT.navy, 0.65) : ACCENT.navyLight },
              "&:disabled": { bgcolor: alpha(theme.palette.text.primary, 0.12), color: alpha(theme.palette.text.primary, 0.3) },
            }}
          >
            {starting ? "Başlıyor..." : label}
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}

// ─── UpcomingExamCard ─────────────────────────────────────────────────────────
function UpcomingExamCard({ x }) {
  const theme = useTheme();
  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        borderRadius: "10px",
        border: `1.5px solid ${theme.palette.divider}`,
        overflow: "hidden",
      }}
    >
      <Box sx={{ height: 4, bgcolor: ACCENT.warning }} />
      <Box sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 800, fontSize: "0.95rem", color: "text.primary", lineHeight: 1.3, mb: 0.8 }}>
          {x.title}
        </Typography>
        <Stack spacing={0.5} sx={{ mb: 1.4 }}>
          <Stack direction="row" alignItems="center" gap={0.8}>
            <CalendarTodayRoundedIcon sx={{ fontSize: 13, color: "text.disabled" }} />
            <Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>Başlangıç: {fmtDateTime(x.startAt)}</Typography>
          </Stack>
          {x.durationMinutes && (
            <Stack direction="row" alignItems="center" gap={0.8}>
              <AccessTimeRoundedIcon sx={{ fontSize: 13, color: "text.disabled" }} />
              <Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>{x.durationMinutes} dakika</Typography>
            </Stack>
          )}
        </Stack>
        <Button
          variant="outlined" size="small" disabled
          sx={{ textTransform: "none", borderRadius: "8px", fontWeight: 700, fontSize: "0.78rem", borderColor: "divider", color: "text.disabled" }}
        >
          Zamanı Bekle
        </Button>
      </Box>
    </Box>
  );
}

// ─── PastExamCard ─────────────────────────────────────────────────────────────
function PastExamCard({ x }) {
  const theme  = useTheme();
  const isDark = theme.palette.mode === "dark";
  const badge  = assignmentBadge(x.assignmentStatus);
  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        borderRadius: "10px",
        border: `1.5px solid ${theme.palette.divider}`,
        overflow: "hidden", opacity: 0.82,
      }}
    >
      <Box sx={{ height: 4, bgcolor: theme.palette.divider }} />
      <Box sx={{ p: 2 }}>
        <Typography sx={{ fontWeight: 700, fontSize: "0.92rem", color: "text.primary", lineHeight: 1.3, mb: 0.8 }}>
          {x.title}
        </Typography>
        <Stack spacing={0.4} sx={{ mb: 1.2 }}>
          <Stack direction="row" alignItems="center" gap={0.8}>
            <CalendarTodayRoundedIcon sx={{ fontSize: 13, color: "text.disabled" }} />
            <Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>Bitiş: {fmtDateTime(x.endAt)}</Typography>
          </Stack>
        </Stack>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Box
            sx={{
              px: 1.2, py: 0.3, borderRadius: "6px",
              bgcolor: alpha(badge.color, isDark ? badge.bgOpacity * 1.4 : badge.bgOpacity),
              border: `1.5px solid ${alpha(badge.color, badge.borderOpacity)}`,
            }}
          >
            <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, color: badge.color }}>{badge.label}</Typography>
          </Box>
          {x.examStatus && (
            <Box
              sx={{
                px: 1.2, py: 0.3, borderRadius: "6px",
                bgcolor: alpha(theme.palette.text.primary, isDark ? 0.1 : 0.05),
                border: `1.5px solid ${theme.palette.divider}`,
              }}
            >
              <Typography sx={{ fontSize: "0.7rem", fontWeight: 600, color: "text.disabled" }}>{x.examStatus}</Typography>
            </Box>
          )}
        </Stack>
      </Box>
    </Box>
  );
}

// ─── EmptyState ───────────────────────────────────────────────────────────────
function EmptyState({ message }) {
  const theme = useTheme();
  return (
    <Box sx={{ py: 5, display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
      <Box
        sx={{
          width: 48, height: 48, borderRadius: "12px",
          bgcolor: alpha(theme.palette.text.primary, theme.palette.mode === "dark" ? 0.08 : 0.04),
          border: `1.5px solid ${theme.palette.divider}`,
          display: "flex", alignItems: "center", justifyContent: "center", mb: 0.5,
        }}
      >
        <DoneAllRoundedIcon sx={{ color: "text.disabled", fontSize: 22 }} />
      </Box>
      <Typography sx={{ color: "text.disabled", fontWeight: 600, fontSize: "0.85rem" }}>
        {message}
      </Typography>
    </Box>
  );
}

// ─── Ana bileşen ──────────────────────────────────────────────────────────────
export default function StudentExams() {
  const nav    = useNavigate();
  const theme  = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [loading,        setLoading]        = useState(true);
  const [me,             setMe]             = useState(null);
  const [fatal,          setFatal]          = useState("");
  const [assignedExams,  setAssignedExams]  = useState([]);
  const [loadingExams,   setLoadingExams]   = useState(false);
  const [examsError,     setExamsError]     = useState("");
  const [startingExamId, setStartingExamId] = useState(null);

  // ── Logic (DOKUNULMADI) ─────────────────────────────────────────────────────
  async function loadMe() {
    try {
      setLoading(true); setFatal("");
      const data = await api.get("/api/users/me");
      setMe(data);
    } catch {
      clearToken();
      nav("/login", { replace: true });
    } finally {
      setLoading(false);
    }
  }

  async function loadAssignedExams() {
    try {
      setLoadingExams(true); setExamsError("");
      const data = await api.get("/api/me/assigned-exams");
      setAssignedExams(Array.isArray(data) ? data : []);
    } catch (e) {
      setExamsError(e?.data?.message || e?.message || "Sınavlar alınamadı.");
      setAssignedExams([]);
    } finally {
      setLoadingExams(false);
    }
  }

  async function handleGoExam(x) {
    const examId  = pickExamId(x);
    const aStatus = String(pickAssignmentStatus(x)).toUpperCase();
    if (!examId) return;

    // ✅ HAFTA 2: Sınav daha başlamamışsa Lobby'ye git (rıza + cihaz + kimlik kontrolü).
    // Eğer öğrenci daha önce başlatmış (STARTED) ise direkt ExamPage'e (devam et).
    if (aStatus === "STARTED") {
      nav(`/exam/${examId}`);
      return;
    }
    if (aStatus === "ASSIGNED") {
      // ⚠️ Eskiden burada doğrudan /start çağrılıp /exam/{id}'ye gidiliyordu.
      // Artık önce Lobby — start çağrısı Lobby'nin son adımında yapılır.
      nav(`/exam/${examId}/lobby`);
    }
  }

  useEffect(() => { loadMe(); }, []); // eslint-disable-line
  useEffect(() => {
    if (!me) return;
    if (me.role !== "STUDENT") { setFatal("Bu sayfa sadece STUDENT içindir."); return; }
    loadAssignedExams();
  }, [me?.role]); // eslint-disable-line

  const categorized = useMemo(
    () => categorizeAssignedExams(assignedExams),
    [assignedExams]
  );

  const stats = useMemo(() => ({
    total:    assignedExams.length,
    active:   categorized.active.length,
    upcoming: categorized.upcoming.length,
    past:     categorized.past.length,
  }), [assignedExams.length, categorized]);

  // ── Loading / Fatal ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <Box sx={{ minHeight: "100vh", bgcolor: "background.default", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 2 }}>
        <CircularProgress color="primary" />
        <Typography color="text.secondary" sx={{ fontWeight: 600 }}>Yükleniyor...</Typography>
      </Box>
    );
  }
  if (fatal) return <Alert severity="error" sx={{ m: 3, borderRadius: "10px" }}>{fatal}</Alert>;
  if (!me)   return null;

  // ─── Render ─────────────────────────────────────────────────────────────────
  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box sx={{ maxWidth: 1200, mx: "auto", px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>

        {/* ═══ BAŞLIK BANDI ═══════════════════════════════════════════════════ */}
        <Box
          sx={{
            borderRadius: "14px", overflow: "hidden", mb: 3,
            boxShadow: isDark
              ? `0 4px 32px ${alpha("#000", 0.5)}`
              : `0 2px 20px ${alpha(ACCENT.navy, 0.09)}`,
          }}
        >
          {/* Koyu üst bant */}
          <Box
            sx={{
              bgcolor: isDark ? alpha(ACCENT.navy, 0.95) : ACCENT.navy,
              px: { xs: 2.5, md: 4 }, py: { xs: 2, md: 2.5 },
              display: "flex", alignItems: "center", justifyContent: "space-between",
              gap: 2, flexWrap: "wrap",
            }}
          >
            <Stack direction="row" alignItems="center" gap={2}>
              <Tooltip title="Dashboard'a Dön">
                <Box
                  onClick={() => nav("/dashboard")}
                  sx={{
                    width: 38, height: 38, borderRadius: "9px",
                    border: `1.5px solid ${alpha("#fff", 0.25)}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    cursor: "pointer", color: alpha("#fff", 0.8),
                    transition: "all 0.18s",
                    "&:hover": { bgcolor: alpha("#fff", 0.1), color: "#fff" },
                  }}
                >
                  <ArrowBackRoundedIcon sx={{ fontSize: 18 }} />
                </Box>
              </Tooltip>
              <Box>
                <Typography sx={{ color: alpha("#fff", 0.5), fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", mb: 0.2 }}>
                  Çevrimiçi Sınav Sistemi
                </Typography>
                <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: { xs: "1.1rem", md: "1.35rem" }, lineHeight: 1.2 }}>
                  Sınavlarım
                </Typography>
              </Box>
            </Stack>

            <Button
              variant="outlined"
              startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
              onClick={loadAssignedExams}
              disabled={loadingExams}
              sx={{
                textTransform: "none", borderRadius: "9px", fontWeight: 700, fontSize: "0.83rem",
                borderColor: alpha("#fff", 0.3), color: alpha("#fff", 0.85), px: 2,
                "&:hover": { borderColor: alpha("#fff", 0.6), bgcolor: alpha("#fff", 0.08) },
              }}
            >
              Yenile
            </Button>
          </Box>

          {/* İstatistik satırı — tema uyumlu */}
          <Box
            sx={{
              bgcolor: "background.paper",
              borderTop: `3px solid ${ACCENT.amber}`,
              px: { xs: 2.5, md: 4 }, py: 2,
              display: "flex", gap: 1.5, flexWrap: "wrap",
            }}
          >
            <StatBox label="Toplam"  value={stats.total} />
            <StatBox label="Aktif"   value={stats.active}   color={ACCENT.success} />
            <StatBox label="Yakında" value={stats.upcoming} color={ACCENT.warning} />
            <StatBox label="Geçmiş"  value={stats.past}     color={ACCENT.info} />
          </Box>
        </Box>

        {/* Hata */}
        {examsError && <Alert severity="error" sx={{ mb: 2.5, borderRadius: "10px" }}>{examsError}</Alert>}

        {/* Yüklenme */}
        {loadingExams ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 6, justifyContent: "center" }}>
            <CircularProgress size={22} color="primary" />
            <Typography color="text.secondary" sx={{ fontWeight: 600 }}>Sınavlar yükleniyor...</Typography>
          </Box>
        ) : (
          <Grid container spacing={2.5}>
            {[
              { type: "active",   title: "Aktif Sınavlar",    accent: ACCENT.success, icon: <PlayArrowRoundedIcon sx={{ fontSize: 18 }} />, items: categorized.active,   empty: "Şu an aktif sınav yok." },
              { type: "upcoming", title: "Yaklaşan Sınavlar", accent: ACCENT.warning, icon: <ScheduleRoundedIcon  sx={{ fontSize: 18 }} />, items: categorized.upcoming, empty: "Yakında sınav yok." },
              { type: "past",     title: "Geçmiş Sınavlar",   accent: ACCENT.info,    icon: <DoneAllRoundedIcon   sx={{ fontSize: 18 }} />, items: categorized.past,     empty: "Geçmiş sınav yok." },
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
                      : `0 2px 12px ${alpha(ACCENT.navy, 0.06)}`,
                    height: "100%",
                  }}
                >
                  <ColumnHeader
                    icon={col.icon}
                    title={col.title}
                    count={col.items.length}
                    accentColor={col.accent}
                  />
                  <Box sx={{ p: 2 }}>
                    {col.items.length === 0 ? (
                      <EmptyState message={col.empty} />
                    ) : (
                      <Stack spacing={1.5}>
                        {col.type === "active" && col.items.map((x) => (
                          <ActiveExamCard key={x.examId} x={x} onGo={handleGoExam} starting={startingExamId === x.examId} />
                        ))}
                        {col.type === "upcoming" && col.items.map((x) => (
                          <UpcomingExamCard key={x.examId} x={x} />
                        ))}
                        {col.type === "past" && col.items.map((x) => (
                          <PastExamCard key={x.examId} x={x} />
                        ))}
                      </Stack>
                    )}
                  </Box>
                </Box>
              </Grid>
            ))}
          </Grid>
        )}

        <Box sx={{ height: 48 }} />
      </Box>
    </Box>
  );
}