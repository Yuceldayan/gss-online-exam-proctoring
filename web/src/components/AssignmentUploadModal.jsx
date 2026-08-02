import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme, alpha } from "@mui/material/styles";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Paper,
  Stack,
  Typography,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  InputAdornment,
  Select,
  MenuItem,
  FormControl,
  Tooltip,
  Collapse,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import UploadFileRoundedIcon from "@mui/icons-material/UploadFileRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import ReportProblemRoundedIcon from "@mui/icons-material/ReportProblemRounded";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import PlayCircleOutlineRoundedIcon from "@mui/icons-material/PlayCircleOutlineRounded";
import AssignmentTurnedInRoundedIcon from "@mui/icons-material/AssignmentTurnedInRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";

import { fetchExamAssignments, uploadAssignmentsCsv } from "../api/examAssignments";

function fmt(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("tr-TR", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(iso);
  }
}

// ✅ Backend response'u esnek okumak için helper'lar
function getAssignmentId(a) {
  return a?.assignmentId ?? a?.id ?? `${a?.examId ?? "x"}-${a?.studentId ?? "y"}`;
}
function getUsername(a) {
  return a?.username ?? a?.student?.username ?? a?.studentUsername ?? "(bilinmiyor)";
}
function getStatus(a) {
  return a?.status ?? "ASSIGNED";
}
function getAssignedAt(a) {
  return a?.assignedAt ?? a?.assigned_at ?? null;
}
function getStartedAt(a) {
  return a?.startedAt ?? a?.started_at ?? null;
}
function getSubmittedAt(a) {
  return a?.submittedAt ?? a?.submitted_at ?? null;
}

// ✅ YENİ — Status etiketleme + renk
const STATUS_META = {
  ASSIGNED: {
    label: "Atandı",
    color: "#1565C0",
    icon: AssignmentTurnedInRoundedIcon,
  },
  STARTED: {
    label: "Başladı",
    color: "#D97706",
    icon: PlayCircleOutlineRoundedIcon,
  },
  SUBMITTED: {
    label: "Teslim Etti",
    color: "#1A7F5A",
    icon: CheckCircleRoundedIcon,
  },
};

function getStatusMeta(status) {
  return (
    STATUS_META[status] || {
      label: status || "Bilinmiyor",
      color: "#64748B",
      icon: HelpOutlineRoundedIcon,
    }
  );
}

// ✅ YENİ — Örnek CSV içeriği
const SAMPLE_CSV =
  "username\n" +
  "ogr_ayse\n" +
  "ogr_mehmet\n" +
  "ogr_zeynep\n" +
  "ogr_can\n";

// ✅ YENİ — CSV preview parser (ilk N satır, basit comma split, BOM-aware)
function parseCsvPreview(text, maxRows = 5) {
  if (!text) return { headers: [], rows: [], totalRows: 0, usernameColIdx: -1, hasUsername: false };
  let normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (normalized.charCodeAt(0) === 0xfeff) {
    normalized = normalized.slice(1);
  }
  const allLines = normalized.split("\n").filter((l) => l.trim().length > 0);
  if (allLines.length === 0) {
    return { headers: [], rows: [], totalRows: 0, usernameColIdx: -1, hasUsername: false };
  }
  const headers = allLines[0]
    .split(",")
    .map((h) => h.trim().replace(/^"|"$/g, ""));
  const usernameColIdx = headers.findIndex(
    (h) => h.toLowerCase() === "username"
  );
  const rows = allLines.slice(1, maxRows + 1).map((line) =>
    line.split(",").map((c) => c.trim().replace(/^"|"$/g, ""))
  );
  return {
    headers,
    rows,
    totalRows: allLines.length - 1,
    usernameColIdx,
    hasUsername: usernameColIdx !== -1,
  };
}

export default function AssignmentUploadModal({ open, onClose, exam }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [file, setFile] = useState(null);
  const [csvPreview, setCsvPreview] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const [assignments, setAssignments] = useState([]);
  const [isLoadingList, setIsLoadingList] = useState(false);

  // ✅ YENİ — Liste arama + filtre
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // ✅ YENİ — Format banner gizli/açık
  const [helpOpen, setHelpOpen] = useState(false);

  const fileInputRef = useRef(null);

  const loadList = async () => {
    if (!exam?.id) return;
    try {
      setIsLoadingList(true);
      setError("");
      const list = await fetchExamAssignments(exam.id);
      setAssignments(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(e.message || "Liste alınamadı.");
      setAssignments([]);
    } finally {
      setIsLoadingList(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setCsvPreview(null);
    setResult(null);
    setError("");
    setSearch("");
    setStatusFilter("all");
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exam?.id]);

  // ✅ YENİ — File seçilince preview oluştur
  const handleFileChange = async (e) => {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setCsvPreview(null);
    setResult(null);
    setError("");
    if (!f) return;

    try {
      const text = await f.text();
      const preview = parseCsvPreview(text, 5);
      setCsvPreview(preview);
      if (!preview.hasUsername) {
        setError(
          "CSV'de 'username' kolonu bulunamadı. Lütfen örnek formatı kullanın."
        );
      }
    } catch (err) {
      setError("CSV dosyası okunamadı: " + (err.message || err));
    }
  };

  // ✅ YENİ — Örnek CSV indirme
  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ornek-ogrenci-listesi.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // ✅ YENİ — Hızlı reset
  const handleClearFile = () => {
    setFile(null);
    setCsvPreview(null);
    setResult(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUpload = async () => {
    if (!file) {
      setError("Lütfen önce CSV dosyası seç.");
      return;
    }
    if (csvPreview && !csvPreview.hasUsername) {
      setError("CSV'de 'username' kolonu yok. Lütfen düzeltip tekrar yükleyin.");
      return;
    }
    try {
      setIsUploading(true);
      setError("");
      const res = await uploadAssignmentsCsv(exam.id, file);
      setResult(res);
      await loadList();
    } catch (e) {
      setError(e.message || "Yükleme başarısız.");
    } finally {
      setIsUploading(false);
    }
  };

  // ✅ YENİ — Filtreli liste
  const filteredAssignments = useMemo(() => {
    const s = search.trim().toLowerCase();
    return assignments.filter((a) => {
      const username = getUsername(a).toLowerCase();
      const status = getStatus(a);
      if (s && !username.includes(s)) return false;
      if (statusFilter !== "all" && status !== statusFilter) return false;
      return true;
    });
  }, [assignments, search, statusFilter]);

  // ✅ YENİ — Durum sayıları (filtre chip'leri için)
  const statusCounts = useMemo(() => {
    const counts = { ASSIGNED: 0, STARTED: 0, SUBMITTED: 0 };
    for (const a of assignments) {
      const s = getStatus(a);
      if (counts[s] !== undefined) counts[s] += 1;
    }
    return counts;
  }, [assignments]);

  if (!open) return null;

  return (
    <Box
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: 1300,
        bgcolor: "rgba(0,0,0,0.55)",
        display: "grid",
        placeItems: "center",
        p: 2,
        overflowY: "auto",
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          width: "min(1100px, 100%)",
          maxHeight: "calc(100vh - 32px)",
          display: "flex",
          flexDirection: "column",
          borderRadius: 3,
          overflow: "hidden",
          bgcolor: "background.paper",
        }}
      >
        {/* ============ HEADER ============ */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{
            p: 2,
            borderBottom: "1px solid",
            borderColor: "divider",
            background: `radial-gradient(1000px 300px at 0% 0%, ${alpha(
              theme.palette.info.main,
              isDark ? 0.14 : 0.08
            )}, transparent 60%)`,
          }}
        >
          <Box>
            <Typography fontWeight={950} sx={{ fontSize: "1.05rem" }}>
              Öğrenci Listesi Yükle (CSV)
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Sınav: <b>{exam?.title}</b>{" "}
              {exam?.id && (
                <Box component="span" sx={{ color: "text.disabled" }}>
                  (ID: {exam.id})
                </Box>
              )}
            </Typography>
          </Box>

          <Stack direction="row" gap={1} alignItems="center">
            <Tooltip title="Listeyi yenile">
              <IconButton
                onClick={loadList}
                sx={{
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                }}
              >
                <RefreshRoundedIcon />
              </IconButton>
            </Tooltip>

            <Tooltip title="Kapat">
              <IconButton
                onClick={onClose}
                sx={{
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                }}
              >
                <CloseRoundedIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>

        {/* ============ SCROLLABLE CONTENT ============ */}
        <Box sx={{ p: 2, overflowY: "auto" }}>
          {/* === HATA === */}
          {error && (
            <Alert
              severity="error"
              sx={{ mb: 1.5, borderRadius: 2 }}
              icon={<ReportProblemRoundedIcon />}
            >
              {error}
            </Alert>
          )}

          {/* ============ ✅ YENİ — CSV FORMAT BANNER ============ */}
          <Paper
            variant="outlined"
            sx={{
              borderRadius: 2.5,
              borderColor: alpha(theme.palette.info.main, 0.35),
              bgcolor: alpha(theme.palette.info.main, isDark ? 0.1 : 0.05),
              p: 1.5,
              mb: 1.8,
            }}
          >
            <Stack direction="row" gap={1.2} alignItems="flex-start">
              <InfoRoundedIcon
                sx={{ color: theme.palette.info.main, mt: 0.3 }}
              />
              <Box sx={{ flex: 1 }}>
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  gap={1}
                  flexWrap="wrap"
                >
                  <Typography
                    fontWeight={800}
                    sx={{ fontSize: "0.92rem", color: theme.palette.info.main }}
                  >
                    CSV nasıl olmalı?
                  </Typography>
                  <Stack direction="row" gap={1}>
                    <Button
                      size="small"
                      startIcon={<DownloadRoundedIcon />}
                      onClick={handleDownloadSample}
                      sx={{
                        textTransform: "none",
                        fontWeight: 700,
                        borderRadius: 2,
                      }}
                    >
                      Örnek CSV indir
                    </Button>
                    <Button
                      size="small"
                      onClick={() => setHelpOpen((v) => !v)}
                      sx={{
                        textTransform: "none",
                        fontWeight: 700,
                        borderRadius: 2,
                      }}
                    >
                      {helpOpen ? "Gizle" : "Detay"}
                    </Button>
                  </Stack>
                </Stack>

                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5 }}
                >
                  Dosya UTF-8 kodlu olmalı ve <b>username</b> kolonu içermeli.
                  Her satır, sisteme kayıtlı bir öğrencinin kullanıcı adıdır.
                </Typography>

                <Collapse in={helpOpen}>
                  <Box
                    sx={{
                      mt: 1.2,
                      p: 1.2,
                      borderRadius: 1.5,
                      bgcolor: alpha("#000", isDark ? 0.25 : 0.04),
                      fontFamily:
                        'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                      fontSize: "0.82rem",
                      lineHeight: 1.6,
                      whiteSpace: "pre",
                      color: "text.primary",
                      overflowX: "auto",
                    }}
                  >
                    {SAMPLE_CSV}
                  </Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: "block", mt: 0.8 }}
                  >
                    • Header satırı (ilk satır) zorunludur. <br />
                    • <b>username</b> kolonu büyük/küçük harf duyarsız çalışır.{" "}
                    <br />
                    • Sistemde bulunmayan kullanıcılar atlanır, sonuçta listelenir.{" "}
                    <br />• Zaten atanmış öğrenciler tekrar eklenmez.
                  </Typography>
                </Collapse>
              </Box>
            </Stack>
          </Paper>

          {/* ============ FILE SEÇ + YÜKLE ============ */}
          <Stack
            direction={{ xs: "column", sm: "row" }}
            gap={1.2}
            alignItems={{ xs: "stretch", sm: "center" }}
          >
            <Button
              component="label"
              variant="outlined"
              startIcon={<UploadFileRoundedIcon />}
              sx={{
                textTransform: "none",
                borderRadius: 2,
                fontWeight: 900,
                minWidth: 140,
              }}
            >
              CSV Seç
              <input
                ref={fileInputRef}
                hidden
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
              />
            </Button>

            <Box sx={{ flex: 1, minWidth: 0 }}>
              {file ? (
                <Stack direction="row" alignItems="center" gap={1}>
                  <Chip
                    label={file.name}
                    onDelete={handleClearFile}
                    size="small"
                    sx={{
                      fontWeight: 700,
                      maxWidth: 320,
                      "& .MuiChip-label": {
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      },
                    }}
                  />
                  {csvPreview && (
                    <Typography variant="caption" color="text.secondary">
                      {csvPreview.totalRows} satır
                    </Typography>
                  )}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Henüz dosya seçilmedi. Üstteki "Örnek CSV indir" butonuyla
                  şablonu indirebilirsin.
                </Typography>
              )}
            </Box>

            <Button
              variant="contained"
              onClick={handleUpload}
              disabled={isUploading || !file || (csvPreview && !csvPreview.hasUsername)}
              sx={{
                textTransform: "none",
                borderRadius: 2,
                fontWeight: 950,
                minWidth: 150,
              }}
              startIcon={
                isUploading ? (
                  <CircularProgress size={16} sx={{ color: "inherit" }} />
                ) : null
              }
            >
              {isUploading ? "Yükleniyor..." : "Yükle & Ata"}
            </Button>
          </Stack>

          {/* ============ ✅ YENİ — CSV PREVIEW TABLOSU ============ */}
          {csvPreview && csvPreview.headers.length > 0 && (
            <Paper
              variant="outlined"
              sx={{
                mt: 1.5,
                borderRadius: 2.5,
                overflow: "hidden",
                borderColor: csvPreview.hasUsername
                  ? alpha(theme.palette.success.main, 0.4)
                  : alpha(theme.palette.error.main, 0.4),
              }}
            >
              <Box
                sx={{
                  px: 1.5,
                  py: 0.8,
                  bgcolor: alpha(
                    csvPreview.hasUsername
                      ? theme.palette.success.main
                      : theme.palette.error.main,
                    isDark ? 0.15 : 0.08
                  ),
                  borderBottom: "1px solid",
                  borderColor: "divider",
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                }}
              >
                {csvPreview.hasUsername ? (
                  <CheckCircleRoundedIcon
                    fontSize="small"
                    sx={{ color: theme.palette.success.main }}
                  />
                ) : (
                  <ReportProblemRoundedIcon
                    fontSize="small"
                    sx={{ color: theme.palette.error.main }}
                  />
                )}
                <Typography
                  fontWeight={800}
                  sx={{
                    fontSize: "0.82rem",
                    color: csvPreview.hasUsername
                      ? theme.palette.success.main
                      : theme.palette.error.main,
                  }}
                >
                  Önizleme — ilk {csvPreview.rows.length} satır
                  {csvPreview.totalRows > csvPreview.rows.length &&
                    ` (toplam ${csvPreview.totalRows} satır)`}
                </Typography>
                {!csvPreview.hasUsername && (
                  <Chip
                    label="username kolonu eksik"
                    size="small"
                    color="error"
                    sx={{ ml: "auto", fontWeight: 700, fontSize: "0.7rem" }}
                  />
                )}
              </Box>

              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell
                        sx={{
                          fontWeight: 800,
                          fontSize: "0.78rem",
                          color: "text.disabled",
                          width: 40,
                        }}
                      >
                        #
                      </TableCell>
                      {csvPreview.headers.map((h, i) => (
                        <TableCell
                          key={i}
                          sx={{
                            fontWeight: 800,
                            fontSize: "0.82rem",
                            bgcolor:
                              i === csvPreview.usernameColIdx
                                ? alpha(theme.palette.success.main, 0.08)
                                : "transparent",
                            color:
                              i === csvPreview.usernameColIdx
                                ? theme.palette.success.main
                                : "text.primary",
                          }}
                        >
                          {h || <em>(boş)</em>}
                          {i === csvPreview.usernameColIdx && " ✓"}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {csvPreview.rows.map((row, ri) => (
                      <TableRow key={ri}>
                        <TableCell sx={{ color: "text.disabled", fontSize: "0.78rem" }}>
                          {ri + 1}
                        </TableCell>
                        {csvPreview.headers.map((_, ci) => (
                          <TableCell
                            key={ci}
                            sx={{
                              fontSize: "0.85rem",
                              fontFamily:
                                ci === csvPreview.usernameColIdx
                                  ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
                                  : "inherit",
                              fontWeight:
                                ci === csvPreview.usernameColIdx ? 700 : 400,
                            }}
                          >
                            {row[ci] || (
                              <Box
                                component="span"
                                sx={{ color: "text.disabled" }}
                              >
                                —
                              </Box>
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          )}

          {/* ============ ✅ YENİ — SONUÇ KARTI (3 renkli özet) ============ */}
          {result && (
            <Paper
              variant="outlined"
              sx={{
                p: 1.6,
                borderRadius: 2.5,
                mt: 1.6,
                bgcolor: alpha(theme.palette.success.main, isDark ? 0.08 : 0.04),
                borderColor: alpha(theme.palette.success.main, 0.3),
              }}
            >
              <Stack direction="row" alignItems="center" gap={1} mb={1.2}>
                <CheckCircleRoundedIcon
                  sx={{ color: theme.palette.success.main }}
                />
                <Typography fontWeight={900}>Yükleme tamamlandı</Typography>
              </Stack>

              <Stack
                direction={{ xs: "column", sm: "row" }}
                gap={1.2}
                sx={{ mb: (result.notFoundUsernames?.length || 0) > 0 ? 1.5 : 0 }}
              >
                <Box
                  sx={{
                    flex: 1,
                    p: 1.2,
                    borderRadius: 2,
                    border: "1px solid",
                    borderColor: alpha(theme.palette.success.main, 0.3),
                    bgcolor: alpha(theme.palette.success.main, isDark ? 0.12 : 0.07),
                    textAlign: "center",
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: "1.6rem",
                      fontWeight: 900,
                      lineHeight: 1,
                      color: theme.palette.success.main,
                    }}
                  >
                    {result.addedCount ?? 0}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      mt: 0.4,
                      letterSpacing: "0.05em",
                      textTransform: "uppercase",
                      color: theme.palette.success.main,
                    }}
                  >
                    ✓ Yeni atandı
                  </Typography>
                </Box>

                <Box
                  sx={{
                    flex: 1,
                    p: 1.2,
                    borderRadius: 2,
                    border: "1px solid",
                    borderColor: alpha(theme.palette.warning.main, 0.3),
                    bgcolor: alpha(theme.palette.warning.main, isDark ? 0.12 : 0.07),
                    textAlign: "center",
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: "1.6rem",
                      fontWeight: 900,
                      lineHeight: 1,
                      color: theme.palette.warning.main,
                    }}
                  >
                    {result.alreadyAssignedCount ?? 0}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      mt: 0.4,
                      letterSpacing: "0.05em",
                      textTransform: "uppercase",
                      color: theme.palette.warning.main,
                    }}
                  >
                    ⚠ Zaten atanmış
                  </Typography>
                </Box>

                <Box
                  sx={{
                    flex: 1,
                    p: 1.2,
                    borderRadius: 2,
                    border: "1px solid",
                    borderColor: alpha(theme.palette.error.main, 0.3),
                    bgcolor: alpha(theme.palette.error.main, isDark ? 0.12 : 0.07),
                    textAlign: "center",
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: "1.6rem",
                      fontWeight: 900,
                      lineHeight: 1,
                      color: theme.palette.error.main,
                    }}
                  >
                    {result.notFoundUsernames?.length || 0}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      mt: 0.4,
                      letterSpacing: "0.05em",
                      textTransform: "uppercase",
                      color: theme.palette.error.main,
                    }}
                  >
                    ✗ Bulunamadı
                  </Typography>
                </Box>
              </Stack>

              {(result.notFoundUsernames?.length || 0) > 0 && (
                <Box>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      color: theme.palette.error.main,
                      display: "block",
                      mb: 0.5,
                    }}
                  >
                    Sistemde bulunamayan kullanıcı adları (ilk 50):
                  </Typography>
                  <Box
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 0.5,
                      maxHeight: 120,
                      overflowY: "auto",
                      p: 1,
                      borderRadius: 1.5,
                      border: "1px dashed",
                      borderColor: alpha(theme.palette.error.main, 0.3),
                    }}
                  >
                    {result.notFoundUsernames.slice(0, 50).map((u) => (
                      <Chip
                        key={u}
                        label={u}
                        size="small"
                        sx={{
                          fontFamily:
                            'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          bgcolor: alpha(theme.palette.error.main, isDark ? 0.18 : 0.08),
                          color: theme.palette.error.main,
                          border: `1px solid ${alpha(theme.palette.error.main, 0.25)}`,
                        }}
                      />
                    ))}
                  </Box>
                </Box>
              )}
            </Paper>
          )}

          <Divider sx={{ my: 2.2 }} />

          {/* ============ ATANAN ÖĞRENCİLER — Başlık + Arama + Filtre ============ */}
          <Stack
            direction={{ xs: "column", sm: "row" }}
            alignItems={{ xs: "stretch", sm: "center" }}
            justifyContent="space-between"
            gap={1.2}
            sx={{ mb: 1.5 }}
          >
            <Stack direction="row" alignItems="center" gap={1.2}>
              <Typography fontWeight={950} sx={{ fontSize: "1rem" }}>
                Atanan Öğrenciler
              </Typography>
              <Chip
                label={`${assignments.length} kayıt`}
                size="small"
                sx={{
                  fontWeight: 700,
                  height: 22,
                  fontSize: "0.72rem",
                  bgcolor: alpha(theme.palette.info.main, isDark ? 0.18 : 0.1),
                  color: theme.palette.info.main,
                  border: `1px solid ${alpha(theme.palette.info.main, 0.3)}`,
                }}
              />
            </Stack>

            {assignments.length > 0 && (
              <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                <TextField
                  size="small"
                  placeholder="Kullanıcı adı ara..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  sx={{
                    width: 200,
                    "& .MuiOutlinedInput-root": { borderRadius: 2 },
                  }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRoundedIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                />

                <FormControl size="small" sx={{ minWidth: 160 }}>
                  <Select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    sx={{
                      borderRadius: 2,
                      fontSize: "0.85rem",
                      fontWeight: 600,
                    }}
                  >
                    <MenuItem value="all" sx={{ fontSize: "0.88rem" }}>
                      Tümü ({assignments.length})
                    </MenuItem>
                    <MenuItem value="ASSIGNED" sx={{ fontSize: "0.88rem" }}>
                      Atandı ({statusCounts.ASSIGNED})
                    </MenuItem>
                    <MenuItem value="STARTED" sx={{ fontSize: "0.88rem" }}>
                      Başladı ({statusCounts.STARTED})
                    </MenuItem>
                    <MenuItem value="SUBMITTED" sx={{ fontSize: "0.88rem" }}>
                      Teslim Etti ({statusCounts.SUBMITTED})
                    </MenuItem>
                  </Select>
                </FormControl>
              </Stack>
            )}
          </Stack>

          {/* ============ LİSTE ============ */}
          {isLoadingList ? (
            <Stack
              direction="row"
              gap={1.2}
              alignItems="center"
              justifyContent="center"
              sx={{ py: 4 }}
            >
              <CircularProgress size={18} />
              <Typography color="text.secondary">Liste yükleniyor...</Typography>
            </Stack>
          ) : assignments.length === 0 ? (
            <Box
              sx={{
                py: 5,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 1,
              }}
            >
              <HelpOutlineRoundedIcon
                sx={{ fontSize: 42, color: "text.disabled" }}
              />
              <Typography color="text.disabled" fontWeight={700}>
                Henüz atama yok
              </Typography>
              <Typography variant="caption" color="text.disabled">
                CSV yükleyerek bu sınava öğrenci ataması yapabilirsin.
              </Typography>
            </Box>
          ) : filteredAssignments.length === 0 ? (
            <Box sx={{ py: 4, textAlign: "center" }}>
              <Typography color="text.disabled" fontWeight={600}>
                Filtreye uyan öğrenci yok.
              </Typography>
              <Button
                size="small"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                }}
                sx={{ textTransform: "none", mt: 0.5 }}
              >
                Filtreleri Temizle
              </Button>
            </Box>
          ) : (
            <TableContainer
              component={Paper}
              variant="outlined"
              sx={{ borderRadius: 2.5 }}
            >
              <Table size="small">
                <TableHead>
                  <TableRow
                    sx={{
                      bgcolor: alpha(
                        theme.palette.background.default,
                        isDark ? 0.4 : 1
                      ),
                    }}
                  >
                    <TableCell sx={{ fontWeight: 800, fontSize: "0.78rem" }}>
                      Kullanıcı Adı
                    </TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: "0.78rem" }}>
                      Durum
                    </TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: "0.78rem" }}>
                      Atandı
                    </TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: "0.78rem" }}>
                      Başladı
                    </TableCell>
                    <TableCell sx={{ fontWeight: 800, fontSize: "0.78rem" }}>
                      Teslim Etti
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredAssignments.map((a) => {
                    const id = getAssignmentId(a);
                    const username = getUsername(a);
                    const status = getStatus(a);
                    const meta = getStatusMeta(status);
                    const StatusIcon = meta.icon;
                    return (
                      <TableRow
                        key={id}
                        sx={{
                          "&:hover": {
                            bgcolor: alpha(
                              theme.palette.action.hover,
                              isDark ? 0.06 : 1
                            ),
                          },
                        }}
                      >
                        <TableCell sx={{ fontWeight: 700, fontSize: "0.88rem" }}>
                          {username}
                        </TableCell>
                        <TableCell>
                          <Chip
                            icon={<StatusIcon style={{ fontSize: 14 }} />}
                            label={meta.label}
                            size="small"
                            sx={{
                              fontWeight: 700,
                              fontSize: "0.72rem",
                              height: 22,
                              bgcolor: alpha(meta.color, isDark ? 0.2 : 0.1),
                              color: meta.color,
                              border: `1px solid ${alpha(meta.color, 0.3)}`,
                              "& .MuiChip-icon": { color: meta.color },
                            }}
                          />
                        </TableCell>
                        <TableCell
                          sx={{ fontSize: "0.8rem", color: "text.secondary" }}
                        >
                          {fmt(getAssignedAt(a))}
                        </TableCell>
                        <TableCell
                          sx={{ fontSize: "0.8rem", color: "text.secondary" }}
                        >
                          {fmt(getStartedAt(a))}
                        </TableCell>
                        <TableCell
                          sx={{ fontSize: "0.8rem", color: "text.secondary" }}
                        >
                          {fmt(getSubmittedAt(a))}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Box>
      </Paper>
    </Box>
  );
}