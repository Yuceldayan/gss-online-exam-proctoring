// src/pages/TeacherExams.jsx
import { useEffect, useMemo, useState } from "react";
import { api } from "../api/http";
import AssignmentUploadModal from "../components/AssignmentUploadModal";
import TeacherProctoringPanel from "../components/TeacherProctoringPanel";

import {
  Box,
  Typography,
  TextField,
  Button,
  Alert,
  Stack,
  CircularProgress,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  IconButton,
  InputAdornment,
  Tooltip,
  Grid,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import PublishRoundedIcon from "@mui/icons-material/PublishRounded";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SortRoundedIcon from "@mui/icons-material/SortRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import QuizRoundedIcon from "@mui/icons-material/QuizRounded";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import ChecklistRoundedIcon from "@mui/icons-material/ChecklistRounded";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

const ACCENT = {
  navy: "#0B1F3A",
  navyLight: "#163256",
  amber: "#E8A020",
  success: "#1A7F5A",
  warning: "#D97706",
  danger: "#C0392B",
  info: "#1565C0",
};

function toDatetimeLocalValue(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
      d.getDate()
    )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

/** datetime-local (YYYY-MM-DDTHH:mm) -> "YYYY-MM-DDTHH:mm:ss" */
function fromDatetimeLocalValue(v) {
  if (!v) return null;
  return `${v}:00`;
}

function fmtTr(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("tr-TR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function statusChipProps(status) {
  const s = status || "DRAFT";
  if (s === "PUBLISHED") return { label: "PUBLISHED", color: ACCENT.success };
  if (s === "CLOSED")    return { label: "CLOSED",    color: ACCENT.danger  };
  return                         { label: "DRAFT",     color: ACCENT.info    };
}

function StatusBadge({ status }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { label, color } = statusChipProps(status);

  return (
    <Box
      sx={{
        px: 1.2,
        py: 0.3,
        borderRadius: "6px",
        bgcolor: alpha(color, isDark ? 0.2 : 0.1),
        border: `1.5px solid ${alpha(color, 0.4)}`,
        display: "inline-flex",
      }}
    >
      <Typography sx={{ fontSize: "0.7rem", fontWeight: 800, color, letterSpacing: "0.06em" }}>
        {label}
      </Typography>
    </Box>
  );
}

export default function TeacherExams() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  // data
  const [exams, setExams] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [selectedExamQuestions, setSelectedExamQuestions] = useState([]);

  // ui state
  const [loading, setLoading] = useState(true);
  const [loadingExamQs, setLoadingExamQs] = useState(false);

  const [savingExam, setSavingExam] = useState(false);
  const [savingExamQ, setSavingExamQ] = useState(false);
  const [deletingExamId, setDeletingExamId] = useState(null);
  const [deletingEqQuestionId, setDeletingEqQuestionId] = useState(null);

  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  // CSV modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedUploadExam, setSelectedUploadExam] = useState(null);

  const openUpload = (exam) => {
    setSelectedUploadExam(exam);
    setUploadOpen(true);
  };
  const closeUpload = () => {
    setUploadOpen(false);
    setSelectedUploadExam(null);
  };

  // ✅ Hafta 5 — Risk Paneli modal state
  const [riskPanelExam, setRiskPanelExam] = useState(null);
  const isRiskPanelOpen = riskPanelExam != null;
  const openRiskPanel = (exam) => setRiskPanelExam(exam);
  const closeRiskPanel = () => setRiskPanelExam(null);

  // create exam form
  const [title, setTitle] = useState("Quiz");
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(10);

  const now = useMemo(() => new Date(), []);
  const defaultStart = useMemo(() => {
    const d = new Date(now.getTime() + 60 * 60 * 1000);
    return toDatetimeLocalValue(d.toISOString());
  }, [now]);
  const defaultEnd = useMemo(() => {
    const d = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    return toDatetimeLocalValue(d.toISOString());
  }, [now]);

  const [startAtLocal, setStartAtLocal] = useState(defaultStart);
  const [endAtLocal, setEndAtLocal] = useState(defaultEnd);

  // selection / add question to exam
  const [selectedExamId, setSelectedExamId] = useState("");
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [points, setPoints] = useState(5);
  const [orderIndex, setOrderIndex] = useState(1);

  // list controls
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortMode, setSortMode] = useState("NEWEST");

  const selectedExam = useMemo(
    () => exams.find((e) => String(e.id) === String(selectedExamId)) || null,
    [exams, selectedExamId]
  );

  const questionMap = useMemo(() => {
    const m = new Map();
    (questions || []).forEach((q) => m.set(String(q.id), q));
    return m;
  }, [questions]);

  async function loadAll() {
    setErr("");
    setOk("");
    setLoading(true);
    try {
      const [examsData, qsData] = await Promise.all([
        api.get("/api/teacher/exams"),
        api.get("/api/teacher/questions"),
      ]);
      setExams(Array.isArray(examsData) ? examsData : []);
      setQuestions(Array.isArray(qsData) ? qsData : []);
    } catch (e) {
      setErr(e?.message || "Veriler yüklenemedi");
    } finally {
      setLoading(false);
    }
  }

  async function loadExamQuestions(examId) {
    if (!examId) return;
    setLoadingExamQs(true);
    setErr("");
    try {
      const data = await api.get(`/api/teacher/exams/${examId}/questions`);
      const arr = Array.isArray(data) ? data : [];
      setSelectedExamQuestions(arr);

      const maxOrder = arr.reduce((mx, x) => Math.max(mx, Number(x.orderIndex || 0)), 0);
      setOrderIndex(maxOrder + 1);
    } catch (e) {
      setErr(e?.message || "Sınav soruları yüklenemedi");
      setSelectedExamQuestions([]);
      setOrderIndex(1);
    } finally {
      setLoadingExamQs(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedExamId) loadExamQuestions(selectedExamId);
    else setSelectedExamQuestions([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExamId]);

  const visibleExams = useMemo(() => {
    const s = search.trim().toLowerCase();
    let list = Array.isArray(exams) ? exams : [];

    if (statusFilter !== "ALL") {
      list = list.filter((e) => (e.status || "DRAFT") === statusFilter);
    }

    if (s) {
      list = list.filter((e) => {
        const t = (e.title || "").toLowerCase();
        const d = (e.description || "").toLowerCase();
        return t.includes(s) || d.includes(s) || String(e.id).includes(s);
      });
    }

    const getKey = (e) => {
      const t = e.startAt ? new Date(e.startAt).getTime() : null;
      if (t && !Number.isNaN(t)) return t;
      return Number(e.id || 0);
    };

    if (sortMode === "TITLE") {
      list = [...list].sort((a, b) => (a.title || "").localeCompare(b.title || "", "tr"));
    } else if (sortMode === "OLDEST") {
      list = [...list].sort((a, b) => getKey(a) - getKey(b));
    } else {
      list = [...list].sort((a, b) => getKey(b) - getKey(a));
    }

    return list;
  }, [exams, search, statusFilter, sortMode]);

  const stats = useMemo(() => {
    const total = exams.length;
    const draft = exams.filter((e) => (e.status || "DRAFT") === "DRAFT").length;
    const published = exams.filter((e) => (e.status || "DRAFT") === "PUBLISHED").length;
    return { total, draft, published };
  }, [exams]);

  async function createExam() {
    setErr("");
    setOk("");

    const t = title.trim();
    if (!t) return setErr("Sınav başlığı boş olamaz");

    const startAt = fromDatetimeLocalValue(startAtLocal);
    const endAt = fromDatetimeLocalValue(endAtLocal);
    if (!startAt || !endAt) return setErr("Başlangıç/bitiş tarihi seçmelisin");

    setSavingExam(true);
    try {
      await api.post("/api/teacher/exams", {
        title: t,
        description: description?.trim() ? description.trim() : null,
        durationMinutes: Number(durationMinutes),
        startAt,
        endAt,
      });
      setOk("Sınav oluşturuldu ✅");
      await loadAll();
    } catch (e) {
      setErr(e?.message || "Sınav oluşturulamadı");
    } finally {
      setSavingExam(false);
    }
  }

  async function publishExam(examId) {
    setErr("");
    setOk("");
    try {
      await api.post(`/api/teacher/exams/${examId}/publish`, {});
      setOk("Sınav yayınlandı ✅");
      await loadAll();
      if (String(examId) === String(selectedExamId)) await loadExamQuestions(examId);
    } catch (e) {
      setErr(e?.message || "Publish başarısız");
    }
  }

  async function closeExam(examId) {
    setErr("");
    setOk("");
    try {
      await api.post(`/api/teacher/exams/${examId}/close`, {});
      setOk("Sınav kapatıldı ✅");
      await loadAll();
      if (String(examId) === String(selectedExamId)) await loadExamQuestions(examId);
    } catch (e) {
      setErr(e?.message || "Close başarısız");
    }
  }

  async function deleteExam(examId) {
  setErr("");
  setOk("");
  setDeletingExamId(examId);

  try {
    await api.del(`/api/teacher/exams/${examId}`);
    setOk("Sınav silindi ✅");

    if (String(examId) === String(selectedExamId)) {
      setSelectedExamId("");
      setSelectedExamQuestions([]);
    }

    await loadAll();

  } catch (e) {
    const msg = e?.message || "";

    if (msg.includes("exam_assignments")) {
      setErr(
        "Bu sınav aktif öğrenci atamaları içerdiği için silinemez. Önce öğrenci atamalarını kaldırın."
      );
    } else {
      setErr("Sınav silinemedi");
    }

  } finally {
    setDeletingExamId(null);
  }
}

  async function addQuestionToExam() {
    setErr("");
    setOk("");

    if (!selectedExamId) return setErr("Önce sınav seç");
    if (!selectedQuestionId) return setErr("Soru seç");

    if (selectedExam?.status !== "DRAFT") {
      return setErr("Soru ekleme/çıkarma sadece DRAFT iken yapılır");
    }

    setSavingExamQ(true);
    try {
      await api.post(`/api/teacher/exams/${selectedExamId}/questions`, {
        questionId: Number(selectedQuestionId),
        points: Number(points),
        orderIndex: Number(orderIndex),
      });
      setOk("Soru sınava eklendi ✅");
      await loadExamQuestions(selectedExamId);
    } catch (e) {
      setErr(e?.message || "Soru eklenemedi");
    } finally {
      setSavingExamQ(false);
    }
  }

  async function removeQuestionFromExam(questionId) {
    setErr("");
    setOk("");

    if (selectedExam?.status !== "DRAFT") {
      return setErr("Soru çıkarma sadece DRAFT iken yapılır");
    }

    setDeletingEqQuestionId(questionId);
    try {
      await api.del(`/api/teacher/exams/${selectedExamId}/questions/${questionId}`);
      setOk("Soru sınavdan çıkarıldı ✅");
      await loadExamQuestions(selectedExamId);
    } catch (e) {
      setErr(e?.message || "Soru çıkarılamadı");
    } finally {
      setDeletingEqQuestionId(null);
    }
  }

  const totalQuestionsInSelectedExam = selectedExamQuestions.length;
  const totalPointsInSelectedExam = selectedExamQuestions.reduce(
    (s, x) => s + Number(x.points || 0),
    0
  );

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box sx={{ maxWidth: 1320, mx: "auto", px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>
        {/* ════════ HEADER ════════ */}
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
              py: { xs: 2.5, md: 3.5 },
              position: "relative",
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                position: "absolute", right: -60, top: -60,
                width: 280, height: 280,
                borderRadius: "50%",
                border: `1px solid ${alpha("#fff", 0.06)}`,
                pointerEvents: "none",
              }}
            />
            <Box
              sx={{
                position: "absolute", right: -20, bottom: -80,
                width: 200, height: 200,
                borderRadius: "50%",
                bgcolor: alpha(ACCENT.amber, 0.07),
                pointerEvents: "none",
              }}
            />

            <Stack
              direction={{ xs: "column", md: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", md: "center" }}
              gap={2}
              sx={{ position: "relative" }}
            >
              <Stack direction="row" gap={2} alignItems="center">
                <Box
                  sx={{
                    width: 50, height: 50,
                    borderRadius: "13px",
                    bgcolor: alpha("#fff", 0.1),
                    border: `1.5px solid ${alpha("#fff", 0.2)}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", flexShrink: 0,
                  }}
                >
                  <QuizRoundedIcon sx={{ fontSize: 24 }} />
                </Box>

                <Box>
                  <Typography
                    sx={{
                      color: alpha("#fff", 0.5),
                      fontSize: "0.7rem", fontWeight: 700,
                      letterSpacing: "0.12em", textTransform: "uppercase",
                      mb: 0.3,
                    }}
                  >
                    Öğretmen Paneli
                  </Typography>

                  <Typography
                    sx={{
                      color: "#fff", fontWeight: 800,
                      fontSize: { xs: "1.2rem", md: "1.6rem" },
                      lineHeight: 1.1,
                    }}
                  >
                    Sınav Yönetimi
                  </Typography>

                  <Typography sx={{ color: alpha("#fff", 0.5), fontSize: "0.8rem", mt: 0.4 }}>
                    Sınav oluştur, soruları yönet, yayınla ve risk panelinden gözetim sonuçlarını incele
                  </Typography>
                </Box>
              </Stack>

              <Button
                variant="outlined"
                startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                onClick={loadAll}
                disabled={loading}
                sx={{
                  textTransform: "none", borderRadius: "10px",
                  fontWeight: 700, fontSize: "0.83rem",
                  borderColor: alpha("#fff", 0.28),
                  color: alpha("#fff", 0.85), px: 2,
                  "&:hover": {
                    borderColor: alpha("#fff", 0.55),
                    bgcolor: alpha("#fff", 0.08),
                  },
                }}
              >
                Yenile
              </Button>
            </Stack>
          </Box>

          <Box
            sx={{
              bgcolor: "background.paper",
              borderTop: `3px solid ${ACCENT.amber}`,
              px: { xs: 3, md: 5 }, py: 2,
              display: "flex", gap: 1.5, flexWrap: "wrap",
            }}
          >
            {[
              { label: "Toplam",    value: stats.total,     color: undefined     },
              { label: "Draft",     value: stats.draft,     color: ACCENT.info   },
              { label: "Published", value: stats.published, color: ACCENT.success },
            ].map((s) => (
              <Box
                key={s.label}
                sx={{
                  flex: 1, minWidth: 90, px: 2, py: 1.5,
                  borderRadius: "12px",
                  border: `1.5px solid ${s.color ? alpha(s.color, 0.3) : theme.palette.divider}`,
                  bgcolor: s.color ? alpha(s.color, isDark ? 0.14 : 0.07) : "background.paper",
                  textAlign: "center",
                }}
              >
                <Typography sx={{ fontSize: "1.4rem", fontWeight: 800, lineHeight: 1, color: s.color ?? "text.primary" }}>
                  {s.value}
                </Typography>
                <Typography
                  sx={{
                    fontSize: "0.68rem", fontWeight: 700,
                    color: "text.disabled", letterSpacing: "0.07em",
                    textTransform: "uppercase", mt: 0.3,
                  }}
                >
                  {s.label}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        {(err || ok) && (
          <Box sx={{ mb: 2.5 }}>
            {err && <Alert severity="error" sx={{ borderRadius: "10px" }}>{err}</Alert>}
            {ok &&  <Alert severity="success" sx={{ borderRadius: "10px" }}>{ok}</Alert>}
          </Box>
        )}

        {/* ════════ TOP GRID ════════ */}
        <Grid container spacing={2.5}>
          {/* LEFT - CREATE */}
          <Grid item xs={12} md={4}>
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "14px",
                border: `1.5px solid ${theme.palette.divider}`,
                overflow: "hidden",
                position: { md: "sticky" }, top: { md: 88 },
                boxShadow: isDark
                  ? `0 2px 12px ${alpha("#000", 0.35)}`
                  : `0 2px 10px ${alpha(ACCENT.navy, 0.06)}`,
              }}
            >
              <Box
                sx={{
                  px: 3, py: 2,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary" }}>
                  Yeni Sınav Oluştur
                </Typography>
              </Box>

              <Box sx={{ p: 3 }}>
                <Stack gap={1.4}>
                  <TextField
                    label="Başlık"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    fullWidth disabled={savingExam}
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                  />
                  <TextField
                    label="Süre (dk)" type="number"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    fullWidth disabled={savingExam}
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                  />
                  <TextField
                    label="Başlangıç" type="datetime-local"
                    value={startAtLocal}
                    onChange={(e) => setStartAtLocal(e.target.value)}
                    fullWidth InputLabelProps={{ shrink: true }} disabled={savingExam}
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                  />
                  <TextField
                    label="Bitiş" type="datetime-local"
                    value={endAtLocal}
                    onChange={(e) => setEndAtLocal(e.target.value)}
                    fullWidth InputLabelProps={{ shrink: true }} disabled={savingExam}
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                  />
                  <TextField
                    label="Açıklama (opsiyonel)"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    fullWidth multiline minRows={3} disabled={savingExam}
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                  />
                  <Button
                    onClick={createExam}
                    variant="contained" disableElevation
                    disabled={savingExam}
                    startIcon={!savingExam ? <AddRoundedIcon /> : null}
                    sx={{ borderRadius: "10px", fontWeight: 800, textTransform: "none", py: 1.15 }}
                  >
                    {savingExam ? (
                      <><CircularProgress size={18} sx={{ mr: 1, color: "white" }} />Oluşturuluyor...</>
                    ) : "Sınav Oluştur"}
                  </Button>

                  <Box
                    sx={{
                      p: 1.5, borderRadius: "10px",
                      border: `1px solid ${alpha(ACCENT.info, 0.22)}`,
                      bgcolor: alpha(ACCENT.info, isDark ? 0.12 : 0.06),
                    }}
                  >
                    <Typography sx={{ fontSize: "0.78rem", color: "text.secondary", lineHeight: 1.5 }}>
                      İpucu: Soru ekleme ve çıkarma işlemleri sadece <b>DRAFT</b> durumundayken yapılır.
                      Sınav yayınlandıktan sonra <b>🛡 Risk Paneli</b> butonu ile gözetim sonuçlarını izleyebilirsin.
                    </Typography>
                  </Box>
                </Stack>
              </Box>
            </Box>
          </Grid>

          {/* RIGHT - EXAMS */}
          <Grid item xs={12} md={8}>
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "14px",
                border: `1.5px solid ${theme.palette.divider}`,
                overflow: "hidden",
                boxShadow: isDark
                  ? `0 2px 12px ${alpha("#000", 0.35)}`
                  : `0 2px 10px ${alpha(ACCENT.navy, 0.06)}`,
              }}
            >
              <Box
                sx={{
                  px: 3, py: 2,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary" }}>
                  Sınavlar
                </Typography>

                <Box
                  sx={{
                    px: 1.2, py: 0.2,
                    borderRadius: "20px",
                    bgcolor: alpha(ACCENT.navy, isDark ? 0.2 : 0.08),
                    border: `1.5px solid ${alpha(ACCENT.navy, 0.2)}`,
                  }}
                >
                  <Typography sx={{ fontWeight: 800, fontSize: "0.75rem", color: isDark ? alpha("#fff", 0.8) : ACCENT.navy }}>
                    {visibleExams.length} sonuç
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ p: 3 }}>
                <Grid container spacing={1.4} sx={{ mb: 2 }}>
                  <Grid item xs={12} md={5}>
                    <TextField
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Ara (id / başlık / açıklama)..."
                      size="small" fullWidth
                      sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchRoundedIcon fontSize="small" />
                          </InputAdornment>
                        ),
                      }}
                    />
                  </Grid>

                  <Grid item xs={6} md={3.5}>
                    <FormControl size="small" fullWidth sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}>
                      <InputLabel>Durum</InputLabel>
                      <Select
                        label="Durum"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                      >
                        <MenuItem value="ALL">Hepsi</MenuItem>
                        <MenuItem value="DRAFT">DRAFT</MenuItem>
                        <MenuItem value="PUBLISHED">PUBLISHED</MenuItem>
                        <MenuItem value="CLOSED">CLOSED</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid item xs={6} md={3.5}>
                    <FormControl size="small" fullWidth sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}>
                      <InputLabel>Sırala</InputLabel>
                      <Select
                        label="Sırala"
                        value={sortMode}
                        onChange={(e) => setSortMode(e.target.value)}
                        startAdornment={
                          <InputAdornment position="start">
                            <SortRoundedIcon fontSize="small" />
                          </InputAdornment>
                        }
                      >
                        <MenuItem value="NEWEST">En yeni</MenuItem>
                        <MenuItem value="OLDEST">En eski</MenuItem>
                        <MenuItem value="TITLE">Başlığa göre</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                </Grid>

                {loading ? (
                  <Stack direction="row" alignItems="center" gap={1.5} sx={{ py: 4, justifyContent: "center" }}>
                    <CircularProgress size={20} color="primary" />
                    <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
                      Yükleniyor...
                    </Typography>
                  </Stack>
                ) : visibleExams.length === 0 ? (
                  <Box sx={{ py: 4, display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                    <HelpOutlineRoundedIcon sx={{ fontSize: 36, color: "text.disabled" }} />
                    <Typography sx={{ color: "text.disabled", fontWeight: 600 }}>
                      Kriterlere uygun sınav yok
                    </Typography>
                  </Box>
                ) : (
                  <Box sx={{ maxHeight: { md: "calc(100vh - 300px)" }, overflow: { md: "auto" }, pr: { md: 0.5 } }}>
                    <Stack gap={1.2}>
                      {visibleExams.map((e) => {
                        const isSelected = String(e.id) === String(selectedExamId);
                        const canUpload = (e.status || "DRAFT") === "PUBLISHED";
                        const hasProctoringData = (e.status || "DRAFT") !== "DRAFT";

                        return (
                          <Box
                            key={e.id}
                            sx={{
                              p: 1.8,
                              borderRadius: "12px",
                              border: `1.5px solid ${isSelected ? theme.palette.primary.main : theme.palette.divider}`,
                              bgcolor: isSelected
                                ? alpha(theme.palette.primary.main, isDark ? 0.08 : 0.04)
                                : "background.paper",
                              transition: "all 0.15s ease",
                            }}
                          >
                            <Stack
                              direction={{ xs: "column", md: "row" }}
                              justifyContent="space-between"
                              alignItems={{ xs: "stretch", md: "flex-start" }}
                              gap={2}
                            >
                              <Box sx={{ minWidth: 0 }}>
                                <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap" sx={{ mb: 0.7 }}>
                                  <Typography sx={{ fontWeight: 800, fontSize: "0.96rem", color: "text.primary" }}>
                                    #{e.id} — {e.title}
                                  </Typography>

                                  <StatusBadge status={e.status} />

                                  {isSelected && (
                                    <Box
                                      sx={{
                                        px: 1.1, py: 0.25,
                                        borderRadius: "6px",
                                        bgcolor: alpha(theme.palette.primary.main, isDark ? 0.2 : 0.1),
                                        border: `1.5px solid ${alpha(theme.palette.primary.main, 0.35)}`,
                                        display: "inline-flex",
                                      }}
                                    >
                                      <Typography sx={{ fontSize: "0.7rem", fontWeight: 800, color: "primary.main", letterSpacing: "0.06em" }}>
                                        SEÇİLİ
                                      </Typography>
                                    </Box>
                                  )}
                                </Stack>

                                <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center" sx={{ mb: !!e.description ? 0.8 : 0 }}>
                                  <Stack direction="row" alignItems="center" gap={0.8}>
                                    <CalendarTodayRoundedIcon sx={{ fontSize: 14, color: "text.disabled" }} />
                                    <Typography sx={{ fontSize: "0.8rem", color: "text.secondary" }}>
                                      {fmtTr(e.startAt)} → {fmtTr(e.endAt)}
                                    </Typography>
                                  </Stack>

                                  <Stack direction="row" alignItems="center" gap={0.8}>
                                    <AccessTimeRoundedIcon sx={{ fontSize: 14, color: "text.disabled" }} />
                                    <Typography sx={{ fontSize: "0.8rem", color: "text.secondary" }}>
                                      {e.durationMinutes} dk
                                    </Typography>
                                  </Stack>
                                </Stack>

                                {!!e.description && (
                                  <Typography
                                    sx={{
                                      fontSize: "0.82rem", color: "text.secondary",
                                      whiteSpace: "pre-wrap",
                                      display: "-webkit-box",
                                      WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
                                      overflow: "hidden",
                                    }}
                                    title={e.description}
                                  >
                                    {e.description}
                                  </Typography>
                                )}
                              </Box>

                              {/* ════════ ACTION BUTTONS ════════ */}
                              <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap" justifyContent="flex-end">
                                <Button
                                  size="small"
                                  variant={isSelected ? "contained" : "outlined"}
                                  onClick={() => setSelectedExamId(String(e.id))}
                                  sx={{ borderRadius: "10px", fontWeight: 800, textTransform: "none", minWidth: 90 }}
                                >
                                  {isSelected ? "Seçili" : "Seç"}
                                </Button>

                                <Tooltip
                                  title={canUpload ? "Öğrenci listesi yükle" : "Atama için sınav PUBLISHED olmalı"}
                                >
                                  <span>
                                    <Button
                                      size="small" variant="outlined"
                                      startIcon={<UploadFileRoundedIcon fontSize="small" />}
                                      onClick={() => openUpload(e)}
                                      disabled={!canUpload}
                                      sx={{ borderRadius: "10px", fontWeight: 800, textTransform: "none" }}
                                    >
                                      CSV Yükle
                                    </Button>
                                  </span>
                                </Tooltip>

                                {/* ✅ HAFTA 5 — RİSK PANELİ butonu */}
                                <Tooltip
                                  title={
                                    hasProctoringData
                                      ? "Sınav risk panelini aç"
                                      : "DRAFT — henüz proctoring kaydı yok ama yine de açılabilir"
                                  }
                                >
                                  <span>
                                    <IconButton
                                      onClick={() => openRiskPanel(e)}
                                      sx={{
                                        border: `1.5px solid ${alpha(ACCENT.danger, hasProctoringData ? 0.55 : 0.25)}`,
                                        bgcolor: alpha(ACCENT.danger, hasProctoringData ? (isDark ? 0.18 : 0.1) : (isDark ? 0.08 : 0.04)),
                                        color: ACCENT.danger,
                                        borderRadius: "10px",
                                        transition: "all 0.15s ease",
                                        "&:hover": {
                                          bgcolor: alpha(ACCENT.danger, isDark ? 0.28 : 0.16),
                                          borderColor: alpha(ACCENT.danger, 0.75),
                                          transform: "translateY(-1px)",
                                        },
                                      }}
                                    >
                                      <ShieldOutlinedIcon fontSize="small" />
                                    </IconButton>
                                  </span>
                                </Tooltip>

                                <Divider orientation="vertical" flexItem sx={{ mx: 0.3, opacity: 0.6 }} />

                                <Tooltip title="Publish (sadece DRAFT)">
                                  <span>
                                    <IconButton
                                      onClick={() => publishExam(e.id)}
                                      disabled={(e.status || "DRAFT") !== "DRAFT"}
                                      sx={{ border: "1px solid", borderColor: "divider", borderRadius: "10px" }}
                                    >
                                      <PublishRoundedIcon fontSize="small" />
                                    </IconButton>
                                  </span>
                                </Tooltip>

                                <Tooltip title="Close">
                                  <span>
                                    <IconButton
                                      onClick={() => closeExam(e.id)}
                                      disabled={(e.status || "DRAFT") === "CLOSED"}
                                      sx={{ border: "1px solid", borderColor: "divider", borderRadius: "10px" }}
                                    >
                                      <BlockRoundedIcon fontSize="small" />
                                    </IconButton>
                                  </span>
                                </Tooltip>

                                <Tooltip title="Sil">
                                  <span>
                                    <IconButton
                                      onClick={() => deleteExam(e.id)}
                                      disabled={deletingExamId === e.id}
                                      sx={{ border: "1px solid", borderColor: "divider", borderRadius: "10px" }}
                                    >
                                      {deletingExamId === e.id ? (
                                        <CircularProgress size={18} />
                                      ) : (
                                        <DeleteOutlineIcon fontSize="small" />
                                      )}
                                    </IconButton>
                                  </span>
                                </Tooltip>
                              </Stack>
                            </Stack>
                          </Box>
                        );
                      })}
                    </Stack>
                  </Box>
                )}
              </Box>
            </Box>
          </Grid>
        </Grid>

        {/* ════════ EXAM QUESTIONS ════════ */}
        <Box
          sx={{
            mt: 2.5,
            bgcolor: "background.paper",
            borderRadius: "14px",
            border: `1.5px solid ${theme.palette.divider}`,
            overflow: "hidden",
            boxShadow: isDark
              ? `0 2px 12px ${alpha("#000", 0.35)}`
              : `0 2px 10px ${alpha(ACCENT.navy, 0.06)}`,
          }}
        >
          <Box
            sx={{
              px: 3, py: 2,
              borderBottom: `1.5px solid ${theme.palette.divider}`,
              bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
              display: "flex", alignItems: "center", justifyContent: "space-between",
              flexWrap: "wrap", gap: 1.2,
            }}
          >
            <Box>
              <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary" }}>
                Sınav Soruları
              </Typography>
              <Typography sx={{ fontSize: "0.78rem", color: "text.secondary", mt: 0.3 }}>
                Seçili sınava soru ekle veya çıkar. (Sadece DRAFT iken)
              </Typography>
            </Box>

            {selectedExam ? (
              <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap" justifyContent="flex-end">
                <Box sx={{ px: 1.2, py: 0.45, borderRadius: "8px", border: `1.5px solid ${theme.palette.divider}` }}>
                  <Typography sx={{ fontSize: "0.76rem", fontWeight: 700 }}>
                    #{selectedExam.id} • {selectedExam.title}
                  </Typography>
                </Box>
                <StatusBadge status={selectedExam.status} />
                <Box sx={{ px: 1.2, py: 0.45, borderRadius: "8px", border: `1.5px solid ${theme.palette.divider}` }}>
                  <Typography sx={{ fontSize: "0.76rem", fontWeight: 700 }}>
                    {selectedExam.durationMinutes} dk
                  </Typography>
                </Box>
              </Stack>
            ) : (
              <Box sx={{ px: 1.2, py: 0.45, borderRadius: "8px", border: `1.5px solid ${theme.palette.divider}` }}>
                <Typography sx={{ fontSize: "0.76rem", fontWeight: 700 }}>Sınav seçilmedi</Typography>
              </Box>
            )}
          </Box>

          <Box sx={{ p: 3 }}>
            {!selectedExamId ? (
              <Box sx={{ py: 4, display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                <ChecklistRoundedIcon sx={{ fontSize: 36, color: "text.disabled" }} />
                <Typography sx={{ color: "text.disabled", fontWeight: 600 }}>
                  Önce yukarıdan bir sınav seçin
                </Typography>
                <Typography sx={{ fontSize: "0.78rem", color: "text.disabled" }}>
                  Seçim yapınca soru ekleme ve çıkarma alanı aktif olur
                </Typography>
              </Box>
            ) : (
              <>
                {/* Summary */}
                <Box
                  sx={{
                    p: 1.6, borderRadius: "12px",
                    border: `1.5px solid ${theme.palette.divider}`,
                    mb: 2,
                    display: "flex", gap: 1, flexWrap: "wrap",
                    alignItems: "center", justifyContent: "space-between",
                  }}
                >
                  <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                    <Box sx={{ px: 1.2, py: 0.45, borderRadius: "8px", border: `1.5px solid ${theme.palette.divider}` }}>
                      <Typography sx={{ fontSize: "0.76rem", fontWeight: 700 }}>
                        Toplam Soru: {totalQuestionsInSelectedExam}
                      </Typography>
                    </Box>

                    <Box sx={{ px: 1.2, py: 0.45, borderRadius: "8px", border: `1.5px solid ${theme.palette.divider}` }}>
                      <Typography sx={{ fontSize: "0.76rem", fontWeight: 700 }}>
                        Toplam Puan: {totalPointsInSelectedExam}
                      </Typography>
                    </Box>

                    <Box sx={{ px: 1.2, py: 0.45, borderRadius: "8px", border: `1.5px solid ${theme.palette.divider}` }}>
                      <Typography sx={{ fontSize: "0.76rem", fontWeight: 700 }}>
                        {fmtTr(selectedExam?.startAt)} → {fmtTr(selectedExam?.endAt)}
                      </Typography>
                    </Box>
                  </Stack>

                  {selectedExam?.status !== "DRAFT" && (
                    <Box
                      sx={{
                        px: 1.2, py: 0.45, borderRadius: "8px",
                        border: `1.5px solid ${alpha(ACCENT.warning, 0.35)}`,
                        bgcolor: alpha(ACCENT.warning, isDark ? 0.16 : 0.08),
                      }}
                    >
                      <Typography sx={{ fontSize: "0.76rem", fontWeight: 700, color: ACCENT.warning }}>
                        Bu sınav {selectedExam.status} — soru değiştirilemez
                      </Typography>
                    </Box>
                  )}
                </Box>

                <Grid container spacing={2}>
                  {/* ADD QUESTION */}
                  <Grid item xs={12} md={4}>
                    <Box
                      sx={{
                        bgcolor: "background.paper",
                        borderRadius: "12px",
                        border: `1.5px solid ${theme.palette.divider}`,
                        overflow: "hidden",
                      }}
                    >
                      <Box
                        sx={{
                          px: 2.2, py: 1.6,
                          borderBottom: `1.5px solid ${theme.palette.divider}`,
                          bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
                        }}
                      >
                        <Typography sx={{ fontWeight: 800, fontSize: "0.84rem", color: "text.primary" }}>
                          Soru Ekle
                        </Typography>
                      </Box>

                      <Box sx={{ p: 2.2 }}>
                        <Stack gap={1.3}>
                          <FormControl fullWidth size="small" sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}>
                            <InputLabel>Soru</InputLabel>
                            <Select
                              label="Soru"
                              value={selectedQuestionId}
                              onChange={(e) => setSelectedQuestionId(e.target.value)}
                              disabled={!selectedExamId}
                            >
                              {questions.map((q) => (
                                <MenuItem key={q.id} value={String(q.id)}>
                                  #{q.id} — {q.content}
                                </MenuItem>
                              ))}
                            </Select>
                          </FormControl>

                          <Stack direction="row" gap={1}>
                            <TextField
                              size="small" label="Puan" type="number"
                              value={points} onChange={(e) => setPoints(e.target.value)}
                              fullWidth
                              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                            />
                            <TextField
                              size="small" label="Sıra" type="number"
                              value={orderIndex} onChange={(e) => setOrderIndex(e.target.value)}
                              fullWidth helperText="max+1"
                              sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                            />
                          </Stack>

                          <Button
                            fullWidth onClick={addQuestionToExam}
                            variant="contained" disableElevation
                            sx={{ borderRadius: "10px", fontWeight: 800, textTransform: "none", py: 1.05 }}
                            disabled={!selectedExamId || selectedExam?.status !== "DRAFT" || savingExamQ}
                            startIcon={!savingExamQ ? <AddRoundedIcon /> : null}
                          >
                            {savingExamQ ? (
                              <><CircularProgress size={18} sx={{ mr: 1, color: "white" }} />Ekleniyor...</>
                            ) : "Soru Ekle"}
                          </Button>
                        </Stack>
                      </Box>
                    </Box>
                  </Grid>

                  {/* LIST QUESTIONS */}
                  <Grid item xs={12} md={8}>
                    <Box
                      sx={{
                        bgcolor: "background.paper",
                        borderRadius: "12px",
                        border: `1.5px solid ${theme.palette.divider}`,
                        overflow: "hidden",
                      }}
                    >
                      <Box
                        sx={{
                          px: 2.2, py: 1.6,
                          borderBottom: `1.5px solid ${theme.palette.divider}`,
                          bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
                          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1,
                        }}
                      >
                        <Typography sx={{ fontWeight: 800, fontSize: "0.84rem", color: "text.primary" }}>
                          Sınavdaki Sorular
                        </Typography>

                        <Box
                          sx={{
                            px: 1.2, py: 0.2,
                            borderRadius: "20px",
                            bgcolor: alpha(ACCENT.navy, isDark ? 0.2 : 0.08),
                            border: `1.5px solid ${alpha(ACCENT.navy, 0.2)}`,
                          }}
                        >
                          <Typography sx={{ fontWeight: 800, fontSize: "0.75rem", color: isDark ? alpha("#fff", 0.8) : ACCENT.navy }}>
                            {selectedExamQuestions.length} kayıt
                          </Typography>
                        </Box>
                      </Box>

                      <Box sx={{ p: 2.2 }}>
                        {loadingExamQs ? (
                          <Stack direction="row" alignItems="center" gap={1.5} sx={{ py: 4, justifyContent: "center" }}>
                            <CircularProgress size={20} color="primary" />
                            <Typography color="text.secondary" sx={{ fontWeight: 600 }}>Yükleniyor...</Typography>
                          </Stack>
                        ) : selectedExamQuestions.length === 0 ? (
                          <Box sx={{ py: 4, display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
                            <ErrorOutlineRoundedIcon sx={{ fontSize: 36, color: "text.disabled" }} />
                            <Typography sx={{ color: "text.disabled", fontWeight: 600 }}>
                              Bu sınavda henüz soru yok
                            </Typography>
                          </Box>
                        ) : (
                          <Box sx={{ overflow: "auto" }}>
                            <Box
                              sx={{
                                display: "grid",
                                gridTemplateColumns: "80px 90px minmax(260px,1fr) 90px",
                                minWidth: 720,
                                borderBottom: `2px solid ${theme.palette.divider}`,
                              }}
                            >
                              {["Sıra", "Puan", "Soru", "İşlem"].map((h, idx) => (
                                <Box key={h} sx={{ px: 2, py: 1.2, textAlign: idx === 3 ? "right" : "left" }}>
                                  <Typography
                                    sx={{
                                      fontSize: "0.68rem", fontWeight: 800,
                                      color: "text.disabled", letterSpacing: "0.08em",
                                      textTransform: "uppercase",
                                    }}
                                  >
                                    {h}
                                  </Typography>
                                </Box>
                              ))}
                            </Box>

                            {selectedExamQuestions
                              .slice()
                              .sort((a, b) => Number(a.orderIndex) - Number(b.orderIndex))
                              .map((eq, i) => {
                                const q = questionMap.get(String(eq.questionId));

                                return (
                                  <Box
                                    key={eq.id ?? `${eq.questionId}-${eq.orderIndex}`}
                                    sx={{
                                      display: "grid",
                                      gridTemplateColumns: "80px 90px minmax(260px,1fr) 90px",
                                      minWidth: 720,
                                      bgcolor:
                                        i % 2 === 0
                                          ? "transparent"
                                          : alpha(theme.palette.text.primary, isDark ? 0.03 : 0.015),
                                      "&:hover": {
                                        bgcolor: alpha(theme.palette.primary.main, isDark ? 0.07 : 0.04),
                                      },
                                      transition: "background 0.15s",
                                      borderBottom: `1px solid ${theme.palette.divider}`,
                                    }}
                                  >
                                    <Box sx={{ px: 2, py: 1.4, display: "flex", alignItems: "center" }}>
                                      <Box sx={{ px: 1.1, py: 0.25, borderRadius: "8px", border: `1.5px solid ${theme.palette.divider}` }}>
                                        <Typography sx={{ fontSize: "0.76rem", fontWeight: 700 }}>{eq.orderIndex}</Typography>
                                      </Box>
                                    </Box>

                                    <Box sx={{ px: 2, py: 1.4, display: "flex", alignItems: "center" }}>
                                      <Box sx={{ px: 1.1, py: 0.25, borderRadius: "8px", border: `1.5px solid ${theme.palette.divider}` }}>
                                        <Typography sx={{ fontSize: "0.76rem", fontWeight: 700 }}>{eq.points}</Typography>
                                      </Box>
                                    </Box>

                                    <Box sx={{ px: 2, py: 1.4 }}>
                                      <Typography sx={{ fontWeight: 800, fontSize: "0.86rem", color: "text.primary" }}>
                                        #{eq.questionId}
                                      </Typography>
                                      <Typography sx={{ color: "text.secondary", whiteSpace: "pre-wrap", mt: 0.3, fontSize: "0.82rem" }}>
                                        {q?.content || "Soru içeriği bulunamadı."}
                                      </Typography>
                                    </Box>

                                    <Box sx={{ px: 2, py: 1.4, display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                                      <Tooltip title="Sınavdan çıkar (DRAFT)">
                                        <span>
                                          <IconButton
                                            onClick={() => removeQuestionFromExam(eq.questionId)}
                                            disabled={selectedExam?.status !== "DRAFT" || deletingEqQuestionId === eq.questionId}
                                            sx={{ border: "1px solid", borderColor: "divider", borderRadius: "10px" }}
                                          >
                                            {deletingEqQuestionId === eq.questionId ? (
                                              <CircularProgress size={18} />
                                            ) : (
                                              <DeleteOutlineIcon fontSize="small" />
                                            )}
                                          </IconButton>
                                        </span>
                                      </Tooltip>
                                    </Box>
                                  </Box>
                                );
                              })}
                          </Box>
                        )}
                      </Box>
                    </Box>
                  </Grid>
                </Grid>
              </>
            )}
          </Box>
        </Box>

        {/* CSV Upload Modal */}
        <AssignmentUploadModal open={uploadOpen} onClose={closeUpload} exam={selectedUploadExam} />

        {/* ════════ ✅ HAFTA 5 — RISK PANEL (Fullscreen Dialog) ════════ */}
        <Dialog
          open={isRiskPanelOpen}
          onClose={closeRiskPanel}
          fullScreen
          PaperProps={{ sx: { bgcolor: "background.default" } }}
        >
          <DialogTitle
            sx={{
              px: { xs: 2, md: 3 },
              py: 1.8,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 2,
              flexWrap: "wrap",
              borderBottom: `1px solid ${theme.palette.divider}`,
              bgcolor: "background.paper",
            }}
          >
            <Stack direction="row" alignItems="center" gap={1.5}>
              <Box
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: "10px",
                  bgcolor: alpha(ACCENT.danger, isDark ? 0.18 : 0.1),
                  border: `1.5px solid ${alpha(ACCENT.danger, 0.4)}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: ACCENT.danger,
                }}
              >
                <ShieldOutlinedIcon fontSize="small" />
              </Box>
              <Box>
                <Typography
                  sx={{
                    fontSize: "0.65rem",
                    fontWeight: 800,
                    color: "text.disabled",
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                  }}
                >
                  Sınav Risk Paneli
                </Typography>
                <Typography sx={{ fontWeight: 800, fontSize: "1rem" }}>
                  #{riskPanelExam?.id} — {riskPanelExam?.title}
                </Typography>
              </Box>
            </Stack>

            <Button
              variant="outlined"
              onClick={closeRiskPanel}
              startIcon={<CloseRoundedIcon />}
              sx={{ textTransform: "none", borderRadius: 2, fontWeight: 700 }}
            >
              Kapat
            </Button>
          </DialogTitle>

          <DialogContent sx={{ p: { xs: 2, md: 3 } }}>
            {isRiskPanelOpen && (
              <TeacherProctoringPanel examId={riskPanelExam.id} />
            )}
          </DialogContent>
        </Dialog>
      </Box>
    </Box>
  );
}