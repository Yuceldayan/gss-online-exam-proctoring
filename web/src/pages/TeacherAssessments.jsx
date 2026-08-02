import { useEffect, useMemo, useState } from "react";
import { api } from "../api/http";
import { getExamResults } from "../api/teacherResults";
import TeacherProctoringPanel from "../components/TeacherProctoringPanel";

import {
  Box,
  Typography,
  Stack,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress,
  Button,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import AssessmentRoundedIcon from "@mui/icons-material/AssessmentRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";

const ACCENT = {
  navy: "#0B1F3A",
  navyLight: "#163256",
  amber: "#E8A020",
  success: "#1A7F5A",
  warning: "#D97706",
  danger: "#C0392B",
  info: "#1565C0",
};

function fmtTr(iso) {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleString("tr-TR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

function statusChip(status) {
  const s = status || "ASSIGNED";
  if (s === "SUBMITTED") return { label: "SUBMITTED", color: ACCENT.success };
  if (s === "STARTED") return { label: "STARTED", color: ACCENT.warning };
  if (s === "EXPIRED") return { label: "EXPIRED", color: ACCENT.danger };
  return { label: "ASSIGNED", color: ACCENT.info };
}

function StatusBadge({ status }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { label, color } = statusChip(status);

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
      <Typography
        sx={{
          fontSize: "0.7rem",
          fontWeight: 800,
          color,
          letterSpacing: "0.06em",
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}

export default function TeacherAssessments() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState("");

  const [loadingExams, setLoadingExams] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);

  const [results, setResults] = useState([]);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const selectedExam = useMemo(
    () => exams.find((e) => String(e.id) === String(selectedExamId)) || null,
    [exams, selectedExamId]
  );

  async function loadExams() {
    setErr("");
    setOk("");
    setLoadingExams(true);

    try {
      const data = await api.get("/api/teacher/exams");
      const list = Array.isArray(data) ? data : [];
      setExams(list);

      setSelectedExamId((prev) => {
        if (prev && list.some((e) => String(e.id) === String(prev))) {
          return prev;
        }
        return list.length > 0 ? String(list[0].id) : "";
      });
    } catch (e) {
      setErr(e?.message || "Sınavlar yüklenemedi");
      setExams([]);
    } finally {
      setLoadingExams(false);
    }
  }

  async function loadResults(examId) {
    if (!examId) {
      setResults([]);
      return;
    }

    setErr("");
    setOk("");
    setLoadingResults(true);

    try {
      const data = await getExamResults(examId);
      setResults(Array.isArray(data) ? data : []);
      setOk("Sonuçlar yüklendi ✅");
    } catch (e) {
      setErr(e?.message || "Sonuçlar yüklenemedi");
      setResults([]);
    } finally {
      setLoadingResults(false);
    }
  }

  useEffect(() => {
    loadExams();
  }, []);

  useEffect(() => {
    if (selectedExamId) {
      loadResults(selectedExamId);
    } else {
      setResults([]);
    }
  }, [selectedExamId]);

  const stats = useMemo(() => {
    if (!results.length) return null;

    const submitted = results.filter(
      (r) => r.assignmentStatus === "SUBMITTED"
    ).length;

    const scored = results.filter((r) => r.score != null);
    const avgScore = scored.length
      ? scored.reduce((sum, r) => sum + Number(r.score || 0), 0) / scored.length
      : 0;

    return {
      total: results.length,
      submitted,
      avgScore: Math.round(avgScore * 10) / 10,
    };
  }, [results]);

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box
        sx={{
          maxWidth: 1320,
          mx: "auto",
          px: { xs: 2, md: 3 },
          py: { xs: 2, md: 3 },
        }}
      >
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
                position: "absolute",
                right: -60,
                top: -60,
                width: 280,
                height: 280,
                borderRadius: "50%",
                border: `1px solid ${alpha("#fff", 0.06)}`,
                pointerEvents: "none",
              }}
            />
            <Box
              sx={{
                position: "absolute",
                right: -20,
                bottom: -80,
                width: 200,
                height: 200,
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
                    width: 50,
                    height: 50,
                    borderRadius: "13px",
                    bgcolor: alpha("#fff", 0.1),
                    border: `1.5px solid ${alpha("#fff", 0.2)}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#fff",
                    flexShrink: 0,
                  }}
                >
                  <AssessmentRoundedIcon sx={{ fontSize: 24 }} />
                </Box>

                <Box>
                  <Typography
                    sx={{
                      color: alpha("#fff", 0.5),
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      mb: 0.3,
                    }}
                  >
                    Öğretmen Paneli
                  </Typography>

                  <Typography
                    sx={{
                      color: "#fff",
                      fontWeight: 800,
                      fontSize: { xs: "1.2rem", md: "1.6rem" },
                      lineHeight: 1.1,
                    }}
                  >
                    Değerlendirme
                  </Typography>

                  <Typography
                    sx={{
                      color: alpha("#fff", 0.5),
                      fontSize: "0.8rem",
                      mt: 0.4,
                    }}
                  >
                    Sınav sonuçlarını ve güvenlik kayıtlarını görüntüle
                  </Typography>
                </Box>
              </Stack>

              <Button
                variant="outlined"
                startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                onClick={() => {
                  loadExams();
                  if (selectedExamId) {
                    loadResults(selectedExamId);
                  }
                }}
                disabled={loadingExams || loadingResults}
                sx={{
                  textTransform: "none",
                  borderRadius: "10px",
                  fontWeight: 700,
                  fontSize: "0.83rem",
                  borderColor: alpha("#fff", 0.28),
                  color: alpha("#fff", 0.85),
                  px: 2,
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

          {stats ? (
            <Box
              sx={{
                bgcolor: "background.paper",
                borderTop: `3px solid ${ACCENT.amber}`,
                px: { xs: 3, md: 5 },
                py: 2,
                display: "flex",
                gap: 1.5,
                flexWrap: "wrap",
              }}
            >
              {[
                { label: "Toplam", value: stats.total, color: undefined },
                {
                  label: "Tamamladı",
                  value: stats.submitted,
                  color: ACCENT.success,
                },
                {
                  label: "Ort. Skor",
                  value: stats.avgScore,
                  color: ACCENT.info,
                },
              ].map((s) => (
                <Box
                  key={s.label}
                  sx={{
                    flex: 1,
                    minWidth: 90,
                    px: 2,
                    py: 1.5,
                    borderRadius: "12px",
                    border: `1.5px solid ${
                      s.color ? alpha(s.color, 0.3) : theme.palette.divider
                    }`,
                    bgcolor: s.color
                      ? alpha(s.color, isDark ? 0.14 : 0.07)
                      : "background.paper",
                    textAlign: "center",
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: "1.4rem",
                      fontWeight: 800,
                      lineHeight: 1,
                      color: s.color ?? "text.primary",
                    }}
                  >
                    {s.value}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: "0.68rem",
                      fontWeight: 700,
                      color: "text.disabled",
                      letterSpacing: "0.07em",
                      textTransform: "uppercase",
                      mt: 0.3,
                    }}
                  >
                    {s.label}
                  </Typography>
                </Box>
              ))}
            </Box>
          ) : (
            <Box
              sx={{
                bgcolor: "background.paper",
                borderTop: `3px solid ${ACCENT.amber}`,
                height: 8,
              }}
            />
          )}
        </Box>

        {(err || ok) && (
          <Box sx={{ mb: 2.5 }}>
            {err && (
              <Alert severity="error" sx={{ borderRadius: "10px", mb: ok ? 1 : 0 }}>
                {err}
              </Alert>
            )}
            {ok && (
              <Alert severity="success" sx={{ borderRadius: "10px" }}>
                {ok}
              </Alert>
            )}
          </Box>
        )}

        <Box
          sx={{
            bgcolor: "background.paper",
            borderRadius: "14px",
            border: `1.5px solid ${theme.palette.divider}`,
            overflow: "hidden",
            mb: 2.5,
            boxShadow: isDark
              ? `0 2px 12px ${alpha("#000", 0.35)}`
              : `0 2px 10px ${alpha(ACCENT.navy, 0.06)}`,
          }}
        >
          <Box
            sx={{
              px: 3,
              py: 2,
              borderBottom: `1.5px solid ${theme.palette.divider}`,
              bgcolor: isDark
                ? alpha(theme.palette.background.paper, 0.6)
                : alpha("#F8FAFC", 1),
            }}
          >
            <Typography
              sx={{
                fontWeight: 800,
                fontSize: "0.88rem",
                color: "text.primary",
              }}
            >
              Sınav Seç
            </Typography>
          </Box>

          <Box sx={{ px: 3, py: 2.5 }}>
            <Stack
              direction={{ xs: "column", md: "row" }}
              gap={2}
              alignItems={{ md: "center" }}
            >
              <FormControl
                size="small"
                sx={{
                  minWidth: 300,
                  "& .MuiOutlinedInput-root": { borderRadius: "10px" },
                }}
              >
                <InputLabel>Sınav Seç</InputLabel>
                <Select
                  label="Sınav Seç"
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  disabled={loadingExams}
                >
                  {(exams || []).map((e) => (
                    <MenuItem key={e.id} value={String(e.id)}>
                      #{e.id} — {e.title} ({e.status})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              {selectedExam && (
                <Stack
                  direction="row"
                  gap={1.5}
                  flexWrap="wrap"
                  alignItems="center"
                >
                  <Stack direction="row" alignItems="center" gap={0.8}>
                    <CalendarTodayRoundedIcon
                      sx={{ fontSize: 14, color: "text.disabled" }}
                    />
                    <Typography
                      sx={{ fontSize: "0.8rem", color: "text.secondary" }}
                    >
                      {fmtTr(selectedExam.startAt)} → {fmtTr(selectedExam.endAt)}
                    </Typography>
                  </Stack>

                  <Stack direction="row" alignItems="center" gap={0.8}>
                    <AccessTimeRoundedIcon
                      sx={{ fontSize: 14, color: "text.disabled" }}
                    />
                    <Typography
                      sx={{ fontSize: "0.8rem", color: "text.secondary" }}
                    >
                      {selectedExam.durationMinutes} dk
                    </Typography>
                  </Stack>
                </Stack>
              )}
            </Stack>
          </Box>
        </Box>

        <Box
          sx={{
            bgcolor: "background.paper",
            borderRadius: "14px",
            border: `1.5px solid ${theme.palette.divider}`,
            overflow: "hidden",
            boxShadow: isDark
              ? `0 2px 12px ${alpha("#000", 0.35)}`
              : `0 2px 10px ${alpha(ACCENT.navy, 0.06)}`,
            mb: 2.5,
          }}
        >
          <Box
            sx={{
              px: 3,
              py: 2,
              borderBottom: `1.5px solid ${theme.palette.divider}`,
              bgcolor: isDark
                ? alpha(theme.palette.background.paper, 0.6)
                : alpha("#F8FAFC", 1),
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Typography
              sx={{
                fontWeight: 800,
                fontSize: "0.88rem",
                color: "text.primary",
              }}
            >
              Öğrenci Sonuçları
            </Typography>

            {results.length > 0 && (
              <Box
                sx={{
                  px: 1.2,
                  py: 0.2,
                  borderRadius: "20px",
                  bgcolor: alpha(ACCENT.navy, isDark ? 0.2 : 0.08),
                  border: `1.5px solid ${alpha(ACCENT.navy, 0.2)}`,
                }}
              >
                <Typography
                  sx={{
                    fontWeight: 800,
                    fontSize: "0.75rem",
                    color: isDark ? alpha("#fff", 0.8) : ACCENT.navy,
                  }}
                >
                  {results.length} kayıt
                </Typography>
              </Box>
            )}
          </Box>

          <Box sx={{ p: 3 }}>
            {loadingExams ? (
              <Stack
                direction="row"
                alignItems="center"
                gap={1.5}
                sx={{ py: 4, justifyContent: "center" }}
              >
                <CircularProgress size={20} color="primary" />
                <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
                  Sınavlar yükleniyor...
                </Typography>
              </Stack>
            ) : !selectedExamId ? (
              <Box
                sx={{
                  py: 4,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 1,
                }}
              >
                <HelpOutlineRoundedIcon
                  sx={{ fontSize: 36, color: "text.disabled" }}
                />
                <Typography sx={{ color: "text.disabled", fontWeight: 600 }}>
                  Önce bir sınav seçin
                </Typography>
              </Box>
            ) : loadingResults ? (
              <Stack
                direction="row"
                alignItems="center"
                gap={1.5}
                sx={{ py: 4, justifyContent: "center" }}
              >
                <CircularProgress size={20} color="primary" />
                <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
                  Sonuçlar yükleniyor...
                </Typography>
              </Stack>
            ) : results.length === 0 ? (
              <Box
                sx={{
                  py: 4,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 1,
                }}
              >
                <ErrorOutlineRoundedIcon
                  sx={{ fontSize: 36, color: "text.disabled" }}
                />
                <Typography sx={{ color: "text.disabled", fontWeight: 600 }}>
                  Bu sınav için sonuç bulunamadı
                </Typography>
                <Typography
                  sx={{ fontSize: "0.78rem", color: "text.disabled" }}
                >
                  Öğrenci submit etti mi? Endpoint veri dönüyor mu?
                </Typography>
              </Box>
            ) : (
              <Box sx={{ overflow: "auto" }}>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns:
                      "80px minmax(220px,1fr) 140px 120px 170px 170px",
                    minWidth: 900,
                  }}
                >
                  {[
                    "Öğrenci",
                    "Kullanıcı",
                    "Durum",
                    "Skor",
                    "Başladı",
                    "Gönderdi",
                  ].map((h) => (
                    <Box
                      key={h}
                      sx={{
                        px: 2,
                        py: 1.2,
                        borderBottom: `2px solid ${theme.palette.divider}`,
                      }}
                    >
                      <Typography
                        sx={{
                          fontSize: "0.68rem",
                          fontWeight: 800,
                          color: "text.disabled",
                          letterSpacing: "0.08em",
                          textTransform: "uppercase",
                        }}
                      >
                        {h}
                      </Typography>
                    </Box>
                  ))}
                </Box>

                {results.map((r, i) => {
                  const scoreText =
                    r.score == null
                      ? "-"
                      : `${r.score} / ${r.totalQuestions ?? "-"}`;

                  return (
                    <Box
                      key={r.assignmentId}
                      sx={{
                        display: "grid",
                        gridTemplateColumns:
                          "80px minmax(220px,1fr) 140px 120px 170px 170px",
                        minWidth: 900,
                        bgcolor:
                          i % 2 === 0
                            ? "transparent"
                            : alpha(
                                theme.palette.text.primary,
                                isDark ? 0.03 : 0.015
                              ),
                        "&:hover": {
                          bgcolor: alpha(
                            theme.palette.primary.main,
                            isDark ? 0.07 : 0.04
                          ),
                        },
                        transition: "background 0.15s",
                        borderBottom: `1px solid ${theme.palette.divider}`,
                      }}
                    >
                      <Box
                        sx={{
                          px: 2,
                          py: 1.5,
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        <Typography
                          sx={{
                            fontWeight: 800,
                            fontSize: "0.85rem",
                            color: "text.primary",
                          }}
                        >
                          #{r.studentId}
                        </Typography>
                      </Box>

                      <Box sx={{ px: 2, py: 1.5 }}>
                        <Typography
                          sx={{
                            fontWeight: 700,
                            fontSize: "0.88rem",
                            color: "text.primary",
                          }}
                        >
                          {r.username}
                        </Typography>
                        <Typography
                          sx={{
                            fontSize: "0.7rem",
                            color: "text.disabled",
                            mt: 0.2,
                          }}
                        >
                          Assignment ID: {r.assignmentId}
                        </Typography>
                      </Box>

                      <Box
                        sx={{
                          px: 2,
                          py: 1.5,
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        <StatusBadge status={r.assignmentStatus} />
                      </Box>

                      <Box sx={{ px: 2, py: 1.5 }}>
                        <Typography
                          sx={{
                            fontWeight: 800,
                            fontSize: "0.88rem",
                            color: "text.primary",
                          }}
                        >
                          {scoreText}
                        </Typography>
                        <Typography
                          sx={{
                            fontSize: "0.7rem",
                            color: "text.disabled",
                            mt: 0.2,
                          }}
                        >
                          Doğru: {r.correctCount ?? "-"}
                        </Typography>
                      </Box>

                      <Box
                        sx={{
                          px: 2,
                          py: 1.5,
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        <Typography
                          sx={{ fontSize: "0.8rem", color: "text.secondary" }}
                        >
                          {fmtTr(r.startedAt)}
                        </Typography>
                      </Box>

                      <Box
                        sx={{
                          px: 2,
                          py: 1.5,
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        <Typography
                          sx={{ fontSize: "0.8rem", color: "text.secondary" }}
                        >
                          {fmtTr(r.submittedAt)}
                        </Typography>
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}
          </Box>
        </Box>

        {selectedExamId && <TeacherProctoringPanel examId={selectedExamId} />}

        <Box sx={{ height: 48 }} />
      </Box>
    </Box>
  );
}