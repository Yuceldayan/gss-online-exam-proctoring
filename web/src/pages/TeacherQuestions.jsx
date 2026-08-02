// src/pages/TeacherQuestions.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/http";

import {
  Box,
  Typography,
  TextField,
  Button,
  Stack,
  CircularProgress,
  Alert,
  IconButton,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tooltip,
  Radio,
  RadioGroup,
  FormControlLabel,
  Chip,
  Grid,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  ToggleButton,
  ToggleButtonGroup,
  Divider,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import OpenInFullOutlinedIcon from "@mui/icons-material/OpenInFullOutlined";
import ClearOutlinedIcon from "@mui/icons-material/ClearOutlined";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import QuizRoundedIcon from "@mui/icons-material/QuizRounded";
import CodeRoundedIcon from "@mui/icons-material/CodeRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import SortRoundedIcon from "@mui/icons-material/SortRounded";
import FilterAltRoundedIcon from "@mui/icons-material/FilterAltRounded";
import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import ImageRoundedIcon from "@mui/icons-material/ImageRounded";

import { resolveAssetUrl } from "../api/http";

const LABELS = ["A", "B", "C", "D", "E"];

const ACCENT = {
  navy: "#0B1F3A",
  navyLight: "#163256",
  amber: "#E8A020",
  success: "#1A7F5A",
  warning: "#D97706",
  danger: "#C0392B",
  info: "#1565C0",
};

function getErrMsg(e, fallback) {
  return e?.message || e?.data?.message || fallback;
}

// Görsel URL'leri http.js'deki ortak helper üzerinden çözüyoruz.
function resolveImageUrl(url) {
  return resolveAssetUrl(url);
}

function stripApiBaseFromUrl(url) {
  if (!url) return null;
  const t = String(url).trim();
  if (!t) return null;
  if (API_BASE && t.startsWith(API_BASE)) return t.replace(API_BASE, "");
  return t;
}

function formatDate(iso) {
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

function emptyOptions() {
  return LABELS.map((l) => ({ label: l, text: "" }));
}

function normalizeOptions(rawOptions) {
  if (!Array.isArray(rawOptions)) {
    return LABELS.map((l) => ({ label: l, text: "", correct: l === "A" }));
  }

  const mapped = LABELS.map((l) => {
    const found = rawOptions.find(
      (x) => String(x?.label || "").toUpperCase() === l
    );
    return {
      label: l,
      text: found?.text ?? "",
      correct: !!found?.correct,
      id: found?.id,
    };
  });

  if (!mapped.some((x) => x.correct)) {
    mapped.forEach((x) => (x.correct = x.label === "A"));
  }

  return mapped;
}

function LetterBadge({ label, active }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  return (
    <Box
      sx={{
        width: 28,
        height: 28,
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: active
          ? theme.palette.primary.main
          : alpha(theme.palette.text.primary, isDark ? 0.14 : 0.08),
        color: active ? "#fff" : "text.secondary",
        fontWeight: 800,
        fontSize: "0.82rem",
        border: `1.5px solid ${
          active
            ? alpha(theme.palette.primary.main, 0.45)
            : theme.palette.divider
        }`,
        flexShrink: 0,
      }}
    >
      {label}
    </Box>
  );
}

export default function TeacherQuestions() {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [content, setContent] = useState("");
  const [codeBlock, setCodeBlock] = useState("");

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const objectUrlRef = useRef("");

  const [options, setOptions] = useState(() => emptyOptions());
  const [correctLabel, setCorrectLabel] = useState("A");

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const [qSearch, setQSearch] = useState("");
  const inputRef = useRef(null);

  const safeFocusRef = useRef(null);

  const [viewOpen, setViewOpen] = useState(false);
  const [viewQ, setViewQ] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);

  const [delOpen, setDelOpen] = useState(false);
  const [delQ, setDelQ] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editQ, setEditQ] = useState(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  // ✅ YENİ — Filtre, sıralama, öğrenci önizleme
  const [kindFilter, setKindFilter] = useState("all"); // all | image | code | rich | textOnly
  const [sortOrder, setSortOrder] = useState("newest"); // newest | oldest | idAsc | idDesc
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState(null);

  function resetForm() {
    setContent("");
    setCodeBlock("");
    setImageFile(null);

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = "";
    }
    setImagePreview("");

    setOptions(emptyOptions());
    setCorrectLabel("A");
  }

  async function load() {
    setErr("");
    setOk("");
    setLoading(true);
    try {
      const data = await api.get("/api/teacher/questions");
      setQuestions(Array.isArray(data) ? data : []);
    } catch (e) {
      setErr(getErrMsg(e, "Sorular yüklenemedi"));
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  function onPickImage(file) {
    setImageFile(file || null);

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = "";
    }

    if (!file) {
      setImagePreview("");
      return;
    }

    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setImagePreview(url);
  }

  function setOptionText(label, text) {
    setOptions((prev) =>
      prev.map((o) => (o.label === label ? { ...o, text } : o))
    );
  }

  const canSubmit = useMemo(() => {
    const t = content.trim();
    if (!t) return false;
    if (options.some((o) => !o.text.trim())) return false;
    if (!correctLabel) return false;
    return true;
  }, [content, options, correctLabel]);

  async function uploadImageIfNeeded() {
    if (!imageFile) return null;

    const fd = new FormData();
    fd.append("file", imageFile);

    const res = await api.post("/api/teacher/uploads/image", fd);
    return res?.imageUrl || null;
  }

  async function addQuestion() {
    if (!canSubmit) return;
    setErr("");
    setOk("");
    setSaving(true);

    try {
      const imageUrl = await uploadImageIfNeeded();

      const payload = {
        content: content.trim(),
        codeBlock: codeBlock.trim() ? codeBlock : null,
        imageUrl: imageUrl,
        options: options.map((o) => ({
          label: o.label,
          text: o.text.trim(),
          correct: o.label === correctLabel,
        })),
      };

      const created = await api.post("/api/teacher/questions", payload);

      setOk("Soru eklendi ✅");
      resetForm();

      if (created && created.id) {
        setQuestions((prev) => [created, ...(Array.isArray(prev) ? prev : [])]);
      } else {
        await load();
      }

      setTimeout(() => inputRef.current?.focus?.(), 50);
    } catch (e) {
      setErr(getErrMsg(e, "Soru eklenemedi"));
    } finally {
      setSaving(false);
    }
  }

  async function fetchQuestionDetail(id) {
    return await api.get(`/api/teacher/questions/${id}`);
  }

  async function openView(q) {
    const id = q?.id;
    if (!id) return;

    setErr("");
    setViewOpen(true);
    setViewLoading(true);
    setViewQ(null);

    try {
      const full = await fetchQuestionDetail(id);
      setViewQ({
        ...full,
        imageUrl: full?.imageUrl ? resolveImageUrl(full.imageUrl) : "",
        options: normalizeOptions(full?.options),
      });
    } catch (e) {
      setErr(getErrMsg(e, "Soru detayı alınamadı"));
      setViewOpen(false);
    } finally {
      setViewLoading(false);
    }
  }

  function closeView() {
    setViewOpen(false);
    setTimeout(() => safeFocusRef.current?.focus?.(), 0);
  }

  function askDelete(q) {
    setDelQ(q);
    setDelOpen(true);
  }

  function closeDelete() {
    if (deleting) return;
    setDelOpen(false);
    setTimeout(() => safeFocusRef.current?.focus?.(), 0);
  }

  async function confirmDelete() {
    if (!delQ?.id) return;
    setDeleting(true);
    setErr("");
    setOk("");
    try {
      await api.del(`/api/teacher/questions/${delQ.id}`);
      setOk("Soru silindi ✅");
      setDelOpen(false);
      setDelQ(null);
      await load();
      setTimeout(() => safeFocusRef.current?.focus?.(), 0);
    } catch (e) {
      setErr(getErrMsg(e, "Soru silinemedi"));
    } finally {
      setDeleting(false);
    }
  }

  async function openEdit(q) {
    const id = q?.id;
    if (!id) return;

    setErr("");
    setEditOpen(true);
    setEditLoading(true);
    setEditQ(null);

    try {
      const full = await fetchQuestionDetail(id);
      const opts = normalizeOptions(full?.options);

      setEditQ({
        id: full.id,
        content: full.content || "",
        codeBlock: full.codeBlock || "",
        imageUrl: full.imageUrl ? resolveImageUrl(full.imageUrl) : "",
        options: opts,
      });
    } catch (e) {
      setErr(getErrMsg(e, "Soru düzenleme detayı alınamadı"));
      setEditOpen(false);
    } finally {
      setEditLoading(false);
    }
  }

  function closeEdit() {
    if (editSaving) return;
    setEditOpen(false);
    setTimeout(() => safeFocusRef.current?.focus?.(), 0);
  }

  async function saveEdit() {
    if (!editQ?.id) return;

    const t = (editQ.content || "").trim();
    if (!t) return setErr("Soru içeriği boş olamaz");

    const opts = Array.isArray(editQ.options) ? editQ.options : [];
    if (opts.length !== 5) return setErr("Şıklar A–E olmalı");
    if (opts.some((o) => !(o.text || "").trim()))
      return setErr("Tüm şıklar dolu olmalı");
    if (!opts.some((o) => o.correct)) return setErr("Doğru şık seç");

    setEditSaving(true);
    setErr("");
    setOk("");

    try {
      const cleanedImageUrl = stripApiBaseFromUrl(editQ.imageUrl);

      await api.put(`/api/teacher/questions/${editQ.id}`, {
        content: t,
        codeBlock: editQ.codeBlock?.trim() ? editQ.codeBlock : null,
        imageUrl: cleanedImageUrl,
        options: opts.map((o) => ({
          label: o.label,
          text: (o.text || "").trim(),
          correct: !!o.correct,
        })),
      });

      setOk("Soru güncellendi ✅");
      setEditOpen(false);
      setEditQ(null);
      await load();
      setTimeout(() => safeFocusRef.current?.focus?.(), 0);
    } catch (e) {
      setErr(getErrMsg(e, "Güncelleme başarısız"));
    } finally {
      setEditSaving(false);
    }
  }

  const filtered = useMemo(() => {
    const s = qSearch.trim().toLowerCase();
    const list = Array.isArray(questions) ? questions : [];

    // ✅ ADIM 1: Tip filtresi (Görselli / Kodlu / Karma / Sadece Metin / Tümü)
    let byKind = list;
    if (kindFilter === "image") {
      byKind = list.filter((q) => !!q.imageUrl);
    } else if (kindFilter === "code") {
      byKind = list.filter((q) => !!q.codeBlock);
    } else if (kindFilter === "rich") {
      byKind = list.filter((q) => !!q.imageUrl && !!q.codeBlock);
    } else if (kindFilter === "textOnly") {
      byKind = list.filter((q) => !q.imageUrl && !q.codeBlock);
    }

    // ✅ ADIM 2: Metin araması (mevcut davranış korunur)
    if (!s) return byKind;
    return byKind.filter((q) => {
      const c = (q?.content || "").toLowerCase();
      return c.includes(s) || String(q?.id || "").includes(s);
    });
  }, [questions, qSearch, kindFilter]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      if (sortOrder === "idAsc") return Number(a?.id || 0) - Number(b?.id || 0);
      if (sortOrder === "idDesc") return Number(b?.id || 0) - Number(a?.id || 0);

      const ta = a?.createdAt
        ? new Date(a.createdAt).getTime()
        : Number(a?.id || 0);
      const tb = b?.createdAt
        ? new Date(b.createdAt).getTime()
        : Number(b?.id || 0);

      if (sortOrder === "oldest") return ta - tb;
      return tb - ta; // newest (default)
    });
    return arr;
  }, [filtered, sortOrder]);

  const stats = useMemo(() => {
    const total = questions.length;
    const withImage = questions.filter((q) => !!q.imageUrl).length;
    const withCode = questions.filter((q) => !!q.codeBlock).length;
    return { total, withImage, withCode };
  }, [questions]);

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box
        sx={{
          maxWidth: 1300,
          mx: "auto",
          px: { xs: 2, md: 3 },
          py: { xs: 2, md: 3 },
        }}
      >
        {/* HEADER */}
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
                  <QuizRoundedIcon sx={{ fontSize: 24 }} />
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
                    Soru Bankası
                  </Typography>

                  <Typography
                    sx={{
                      color: alpha("#fff", 0.5),
                      fontSize: "0.8rem",
                      mt: 0.4,
                    }}
                  >
                    Soru + şıklar (A–E) + doğru şık + görsel + kod bloğu
                  </Typography>
                </Box>
              </Stack>

              <Stack direction="row" gap={1} alignItems="center">
                <Box
                  tabIndex={-1}
                  ref={safeFocusRef}
                  sx={{
                    width: 1,
                    height: 1,
                    outline: "none",
                    position: "absolute",
                    left: -9999,
                    top: -9999,
                  }}
                />
                <Button
                  variant="outlined"
                  startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                  onClick={load}
                  disabled={loading}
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
            </Stack>
          </Box>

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
              { label: "Toplam", value: stats.total, color: undefined, kind: "all" },
              { label: "Görselli", value: stats.withImage, color: ACCENT.info, kind: "image" },
              { label: "Kodlu", value: stats.withCode, color: ACCENT.success, kind: "code" },
            ].map((s) => {
              const isActive = kindFilter === s.kind;
              return (
              <Box
                key={s.label}
                role="button"
                tabIndex={0}
                onClick={() => setKindFilter(s.kind)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setKindFilter(s.kind);
                  }
                }}
                sx={{
                  flex: 1,
                  minWidth: 90,
                  px: 2,
                  py: 1.5,
                  borderRadius: "12px",
                  border: `1.5px solid ${
                    isActive
                      ? s.color ?? ACCENT.navy
                      : s.color ? alpha(s.color, 0.3) : theme.palette.divider
                  }`,
                  bgcolor: isActive
                    ? (s.color ? alpha(s.color, isDark ? 0.28 : 0.16) : alpha(ACCENT.navy, isDark ? 0.2 : 0.08))
                    : (s.color ? alpha(s.color, isDark ? 0.14 : 0.07) : "background.paper"),
                  textAlign: "center",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  outline: "none",
                  position: "relative",
                  "&:hover": {
                    borderColor: s.color ?? ACCENT.navy,
                    transform: "translateY(-1px)",
                  },
                  "&:focus-visible": {
                    boxShadow: `0 0 0 3px ${alpha(s.color ?? ACCENT.navy, 0.25)}`,
                  },
                }}
              >
                {isActive && (
                  <Box
                    sx={{
                      position: "absolute",
                      top: 4,
                      right: 4,
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      bgcolor: s.color ?? ACCENT.navy,
                    }}
                  />
                )}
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
                    color: isActive ? (s.color ?? ACCENT.navy) : "text.disabled",
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    mt: 0.3,
                  }}
                >
                  {s.label}
                </Typography>
              </Box>
              );
            })
            }
          </Box>
        </Box>

        {(err || ok) && (
          <Box sx={{ mb: 2.5 }}>
            {err && (
              <Alert severity="error" sx={{ borderRadius: "10px" }}>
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

        <Grid container spacing={2.5}>
          {/* LEFT */}
          <Grid item xs={12} md={6}>
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "14px",
                border: `1.5px solid ${theme.palette.divider}`,
                overflow: "hidden",
                position: { md: "sticky" },
                top: { md: 88 },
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
                  Yeni Soru
                </Typography>
              </Box>

              <Box sx={{ p: 3 }}>
                <Stack gap={1.5}>
                  <TextField
                    inputRef={inputRef}
                    fullWidth
                    label="Soru içeriği"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    multiline
                    rows={2}
                    size="small"
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                  />

                  <TextField
                    fullWidth
                    multiline
                    rows={3}
                    label="Kod bloğu (opsiyonel)"
                    placeholder="public static void main..."
                    value={codeBlock}
                    onChange={(e) => setCodeBlock(e.target.value)}
                    size="small"
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                  />

                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    gap={1.2}
                    alignItems={{ xs: "stretch", sm: "center" }}
                  >
                    <Button
                      component="label"
                      variant="outlined"
                      size="small"
                      startIcon={<ImageOutlinedIcon />}
                      sx={{
                        borderRadius: "10px",
                        textTransform: "none",
                        fontWeight: 800,
                      }}
                    >
                      Görsel seç
                      <input
                        type="file"
                        hidden
                        accept="image/*"
                        onChange={(e) => onPickImage(e.target.files?.[0])}
                      />
                    </Button>

                    {imagePreview && (
                      <Stack direction="row" alignItems="center" gap={1}>
                        <img
                          src={imagePreview}
                          alt="preview"
                          style={{
                            width: 60,
                            height: 60,
                            objectFit: "cover",
                            borderRadius: 10,
                            border: `1px solid ${alpha("#000", 0.08)}`,
                          }}
                        />
                        <IconButton
                          size="small"
                          onClick={() => onPickImage(null)}
                          sx={{
                            border: "1px solid",
                            borderColor: "divider",
                            borderRadius: "10px",
                          }}
                        >
                          <ClearOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    )}
                  </Stack>

                  <Box
                    sx={{
                      height: 1,
                      bgcolor: "divider",
                      my: 0.5,
                    }}
                  />

                  <Typography
                    sx={{
                      fontWeight: 800,
                      fontSize: "0.84rem",
                      color: "text.primary",
                    }}
                  >
                    Şıklar (A–E)
                  </Typography>

                  <Stack gap={1}>
                    {LABELS.map((l) => (
                      <TextField
                        key={l}
                        fullWidth
                        size="small"
                        placeholder={`Şık ${l}`}
                        value={options.find((o) => o.label === l)?.text || ""}
                        onChange={(e) => setOptionText(l, e.target.value)}
                        sx={{
                          "& .MuiOutlinedInput-root": { borderRadius: "10px" },
                        }}
                        InputProps={{
                          startAdornment: (
                            <InputAdornment position="start">
                              <LetterBadge
                                label={l}
                                active={correctLabel === l}
                              />
                            </InputAdornment>
                          ),
                        }}
                      />
                    ))}
                  </Stack>

                  <Box>
                    <Typography
                      sx={{
                        fontWeight: 800,
                        fontSize: "0.84rem",
                        color: "text.primary",
                        mb: 0.5,
                      }}
                    >
                      Doğru Şık
                    </Typography>
                    <RadioGroup
                      row
                      value={correctLabel}
                      onChange={(e) => setCorrectLabel(e.target.value)}
                    >
                      {LABELS.map((l) => (
                        <FormControlLabel
                          key={l}
                          value={l}
                          control={<Radio size="small" />}
                          label={l}
                          sx={{ mr: 1 }}
                        />
                      ))}
                    </RadioGroup>
                  </Box>

                  {/* ✅ YENİ — Öğrenci Önizleme butonu (sınavda nasıl görünecek?) */}
                  <Button
                    variant="outlined"
                    onClick={() => {
                      setPreviewData({
                        content: content || "(soru metni boş)",
                        codeBlock,
                        imageUrl: imagePreview, // form'daki object URL kullan, henüz upload edilmemiş olabilir
                        options: options.map((o) => ({ label: o.label, text: o.text })),
                        correctLabel,
                      });
                      setPreviewOpen(true);
                    }}
                    startIcon={<VisibilityOutlinedIcon />}
                    size="medium"
                    sx={{
                      borderRadius: "10px",
                      fontWeight: 700,
                      textTransform: "none",
                      mt: 0.5,
                      py: 1.1,
                      borderColor: alpha(ACCENT.navy, 0.3),
                      color: ACCENT.navy,
                      "&:hover": {
                        borderColor: ACCENT.navy,
                        bgcolor: alpha(ACCENT.navy, 0.04),
                      },
                      ...(isDark && {
                        borderColor: alpha("#fff", 0.25),
                        color: alpha("#fff", 0.85),
                        "&:hover": {
                          borderColor: alpha("#fff", 0.5),
                          bgcolor: alpha("#fff", 0.04),
                        },
                      }),
                    }}
                  >
                    Öğrenci Önizleme
                  </Button>

                  <Button
                    variant="contained"
                    disableElevation
                    onClick={addQuestion}
                    disabled={!canSubmit || saving}
                    startIcon={!saving ? <AddRoundedIcon /> : null}
                    size="medium"
                    sx={{
                      borderRadius: "10px",
                      fontWeight: 800,
                      textTransform: "none",
                      mt: 0.5,
                      py: 1.1,
                    }}
                  >
                    {saving ? (
                      <>
                        <CircularProgress size={18} sx={{ mr: 1, color: "white" }} />
                        Ekleniyor...
                      </>
                    ) : (
                      "Soru + Şıkları Kaydet"
                    )}
                  </Button>
                </Stack>
              </Box>
            </Box>
          </Grid>

          {/* RIGHT */}
          <Grid item xs={12} md={6}>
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
                  Sorular
                </Typography>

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
                    {sorted.length} kayıt
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ p: 3 }}>
                <TextField
                  value={qSearch}
                  onChange={(e) => setQSearch(e.target.value)}
                  placeholder="ID veya içerikle ara..."
                  size="small"
                  fullWidth
                  sx={{
                    mb: 1.5,
                    "& .MuiOutlinedInput-root": { borderRadius: "10px" },
                  }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRoundedIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                />

                {/* ✅ YENİ — Filtre chip'leri + sıralama dropdown */}
                <Stack
                  direction="row"
                  gap={1}
                  alignItems="center"
                  sx={{ mb: 1.8, flexWrap: "wrap" }}
                >
                  <FilterAltRoundedIcon
                    fontSize="small"
                    sx={{ color: "text.disabled" }}
                  />
                  <ToggleButtonGroup
                    value={kindFilter}
                    exclusive
                    size="small"
                    onChange={(_, v) => v && setKindFilter(v)}
                    sx={{
                      "& .MuiToggleButton-root": {
                        textTransform: "none",
                        fontWeight: 700,
                        fontSize: "0.72rem",
                        py: 0.3,
                        px: 1.2,
                        borderRadius: "8px !important",
                        border: `1px solid ${theme.palette.divider}`,
                        ml: "0 !important",
                        mr: 0.4,
                        "&.Mui-selected": {
                          bgcolor: alpha(ACCENT.navy, isDark ? 0.25 : 0.1),
                          color: isDark ? alpha("#fff", 0.95) : ACCENT.navy,
                          borderColor: alpha(ACCENT.navy, 0.4),
                          "&:hover": {
                            bgcolor: alpha(ACCENT.navy, isDark ? 0.32 : 0.15),
                          },
                        },
                      },
                    }}
                  >
                    <ToggleButton value="all">Tümü</ToggleButton>
                    <ToggleButton value="textOnly">Sade</ToggleButton>
                    <ToggleButton value="image">Görselli</ToggleButton>
                    <ToggleButton value="code">Kodlu</ToggleButton>
                    <ToggleButton value="rich">Karma</ToggleButton>
                  </ToggleButtonGroup>

                  <Box sx={{ flex: 1 }} />

                  <FormControl size="small" sx={{ minWidth: 130 }}>
                    <Select
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      startAdornment={
                        <SortRoundedIcon
                          fontSize="small"
                          sx={{ color: "text.disabled", mr: 0.5 }}
                        />
                      }
                      sx={{
                        borderRadius: "10px",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        "& .MuiSelect-select": { py: 0.6 },
                      }}
                    >
                      <MenuItem value="newest" sx={{ fontSize: "0.85rem" }}>
                        En Yeni
                      </MenuItem>
                      <MenuItem value="oldest" sx={{ fontSize: "0.85rem" }}>
                        En Eski
                      </MenuItem>
                      <MenuItem value="idAsc" sx={{ fontSize: "0.85rem" }}>
                        ID Artan
                      </MenuItem>
                      <MenuItem value="idDesc" sx={{ fontSize: "0.85rem" }}>
                        ID Azalan
                      </MenuItem>
                    </Select>
                  </FormControl>
                </Stack>

                {loading ? (
                  <Stack
                    direction="row"
                    alignItems="center"
                    gap={1.5}
                    sx={{ py: 4, justifyContent: "center" }}
                  >
                    <CircularProgress size={20} color="primary" />
                    <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
                      Yükleniyor...
                    </Typography>
                  </Stack>
                ) : sorted.length === 0 ? (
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
                      Henüz soru yok
                    </Typography>
                  </Box>
                ) : (
                  <Box
                    sx={{
                      maxHeight: { xs: "unset", md: "calc(100vh - 220px)" },
                      overflow: { xs: "visible", md: "auto" },
                      pr: { md: 0.5 },
                    }}
                  >
                    <Stack gap={1.2}>
                      {sorted.map((q) => {
                        const dateText = formatDate(q.createdAt);

                        return (
                          <Box
                            key={q.id}
                            sx={{
                              p: 1.7,
                              borderRadius: "12px",
                              border: `1.5px solid ${theme.palette.divider}`,
                              display: "flex",
                              alignItems: "flex-start",
                              justifyContent: "space-between",
                              gap: 1.5,
                            }}
                          >
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Stack
                                direction="row"
                                gap={1}
                                alignItems="center"
                                sx={{ mb: 0.5, flexWrap: "wrap" }}
                              >
                                <Typography
                                  sx={{
                                    fontWeight: 800,
                                    fontSize: "0.94rem",
                                    color: "text.primary",
                                  }}
                                >
                                  #{q.id}
                                </Typography>

                                {dateText && (
                                  <Typography
                                    sx={{
                                      fontSize: "0.75rem",
                                      color: "text.disabled",
                                    }}
                                  >
                                    {dateText}
                                  </Typography>
                                )}

                                {q.imageUrl && (
                                  <Chip
                                    size="small"
                                    icon={<ImageRoundedIcon style={{ fontSize: 14 }} />}
                                    label="Görsel"
                                    variant="outlined"
                                    sx={{
                                      height: 22,
                                      fontSize: "0.7rem",
                                      fontWeight: 700,
                                      borderColor: alpha(ACCENT.info, 0.4),
                                      color: ACCENT.info,
                                    }}
                                  />
                                )}
                                {q.codeBlock && (
                                  <Chip
                                    size="small"
                                    icon={<CodeRoundedIcon style={{ fontSize: 14 }} />}
                                    label="Kod"
                                    variant="outlined"
                                    sx={{
                                      height: 22,
                                      fontSize: "0.7rem",
                                      fontWeight: 700,
                                      borderColor: alpha(ACCENT.success, 0.4),
                                      color: ACCENT.success,
                                    }}
                                  />
                                )}
                                {/* ✅ YENİ — Doğru şık rozeti */}
                                {Array.isArray(q.options) &&
                                  q.options.find((o) => o.correct) && (
                                    <Chip
                                      size="small"
                                      icon={
                                        <CheckCircleRoundedIcon
                                          style={{ fontSize: 14 }}
                                        />
                                      }
                                      label={`Doğru: ${
                                        q.options.find((o) => o.correct)?.label ||
                                        "?"
                                      }`}
                                      sx={{
                                        height: 22,
                                        fontSize: "0.7rem",
                                        fontWeight: 700,
                                        bgcolor: alpha(ACCENT.success, isDark ? 0.2 : 0.1),
                                        color: ACCENT.success,
                                        border: `1px solid ${alpha(
                                          ACCENT.success,
                                          0.3
                                        )}`,
                                        "& .MuiChip-icon": {
                                          color: ACCENT.success,
                                        },
                                      }}
                                    />
                                  )}
                              </Stack>

                              <Typography
                                sx={{
                                  color: "text.secondary",
                                  fontSize: "0.83rem",
                                  display: "-webkit-box",
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: "vertical",
                                  overflow: "hidden",
                                  whiteSpace: "pre-wrap",
                                }}
                                title={q.content}
                              >
                                {q.content}
                              </Typography>
                            </Box>

                            <Stack direction="row" gap={0.6}>
                              {/* ✅ YENİ — Öğrenci Önizleme (kart bazlı) */}
                              <Tooltip title="Öğrenci Önizleme">
                                <IconButton
                                  size="small"
                                  onClick={async () => {
                                    // Detay yüklü değilse load et
                                    let full = q;
                                    if (!Array.isArray(q.options) || q.options.length === 0) {
                                      try {
                                        full = await fetchQuestionDetail(q.id);
                                      } catch {
                                        full = q;
                                      }
                                    }
                                    const correct = (full.options || []).find(
                                      (o) => o.correct
                                    );
                                    setPreviewData({
                                      content: full.content || "",
                                      codeBlock: full.codeBlock || "",
                                      imageUrl: full.imageUrl
                                        ? resolveImageUrl(full.imageUrl)
                                        : "",
                                      options: (full.options || []).map((o) => ({
                                        label: o.label,
                                        text: o.text,
                                      })),
                                      correctLabel: correct?.label || null,
                                    });
                                    setPreviewOpen(true);
                                  }}
                                  sx={{
                                    border: "1px solid",
                                    borderColor: "divider",
                                    borderRadius: "10px",
                                    color: ACCENT.navy,
                                    "&:hover": {
                                      borderColor: ACCENT.navy,
                                      bgcolor: alpha(ACCENT.navy, 0.06),
                                    },
                                  }}
                                >
                                  <VisibilityOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>

                              <Tooltip title="Görüntüle">
                                <IconButton
                                  size="small"
                                  onClick={() => openView(q)}
                                  sx={{
                                    border: "1px solid",
                                    borderColor: "divider",
                                    borderRadius: "10px",
                                  }}
                                >
                                  <OpenInFullOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>

                              <Tooltip title="Düzenle">
                                <IconButton
                                  size="small"
                                  onClick={() => openEdit(q)}
                                  sx={{
                                    border: "1px solid",
                                    borderColor: "divider",
                                    borderRadius: "10px",
                                  }}
                                >
                                  <EditOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>

                              <Tooltip title="Sil">
                                <IconButton
                                  size="small"
                                  onClick={() => askDelete(q)}
                                  sx={{
                                    border: "1px solid",
                                    borderColor: "divider",
                                    borderRadius: "10px",
                                  }}
                                >
                                  <DeleteOutlineIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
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

        {/* ✅ YENİ — Öğrenci Önizleme Modal'ı (sınav ekranında nasıl görünecek?) */}
        <Dialog
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          maxWidth="md"
          fullWidth
          PaperProps={{ sx: { borderRadius: "16px" } }}
        >
          <DialogTitle
            sx={{
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              gap: 1.2,
              borderBottom: `1.5px solid ${theme.palette.divider}`,
              bgcolor: alpha(ACCENT.navy, isDark ? 0.18 : 0.05),
            }}
          >
            <SchoolRoundedIcon sx={{ color: ACCENT.navy }} />
            Öğrenci Önizleme
            <Chip
              label="Sınav ekranındaki görünüm"
              size="small"
              sx={{
                ml: "auto",
                fontWeight: 700,
                fontSize: "0.7rem",
                bgcolor: alpha(ACCENT.amber, isDark ? 0.25 : 0.15),
                color: ACCENT.amber,
                border: `1px solid ${alpha(ACCENT.amber, 0.35)}`,
              }}
            />
          </DialogTitle>

          <DialogContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
            {previewData ? (
              <Box>
                {/* Görsel */}
                {previewData.imageUrl && (
                  <Box
                    sx={{
                      mb: 2.5,
                      display: "flex",
                      justifyContent: "center",
                      width: "100%",
                    }}
                  >
                    <Box
                      component="img"
                      src={previewData.imageUrl}
                      alt="Soru görseli"
                      draggable={false}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      sx={{
                        maxWidth: "100%",
                        maxHeight: 320,
                        borderRadius: 2,
                        border: `1px solid ${theme.palette.divider}`,
                        boxShadow: isDark ? 0 : 2,
                        objectFit: "contain",
                        bgcolor: alpha(theme.palette.background.default, 0.5),
                      }}
                    />
                  </Box>
                )}

                {/* Soru metni */}
                <Typography
                  sx={{
                    fontSize: { xs: "1rem", md: "1.1rem" },
                    fontWeight: 600,
                    lineHeight: 1.75,
                    color: "text.primary",
                    mb: previewData.codeBlock ? 2 : 3,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                >
                  {previewData.content || "(soru metni boş)"}
                </Typography>

                {/* Kod bloğu */}
                {previewData.codeBlock && (
                  <Box
                    sx={{
                      mb: 3,
                      borderRadius: 2,
                      overflow: "hidden",
                      border: `1px solid ${alpha(theme.palette.divider, 0.6)}`,
                      bgcolor: "#1e293b",
                    }}
                  >
                    <Box
                      sx={{
                        px: 1.75,
                        py: 0.75,
                        bgcolor: "#0f172a",
                        borderBottom: `1px solid ${alpha("#fff", 0.08)}`,
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                      }}
                    >
                      <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#ef4444" }} />
                      <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#f59e0b" }} />
                      <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "#10b981" }} />
                      <Typography
                        sx={{
                          ml: 1,
                          fontSize: "0.72rem",
                          fontWeight: 600,
                          color: alpha("#fff", 0.55),
                          letterSpacing: 0.5,
                          textTransform: "uppercase",
                        }}
                      >
                        Kod
                      </Typography>
                    </Box>
                    <Box
                      component="pre"
                      sx={{
                        m: 0,
                        p: 2,
                        color: "#e2e8f0",
                        fontFamily:
                          'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
                        fontSize: "0.875rem",
                        lineHeight: 1.65,
                        overflowX: "auto",
                        whiteSpace: "pre",
                        maxHeight: 320,
                      }}
                    >
                      {previewData.codeBlock}
                    </Box>
                  </Box>
                )}

                {/* Şıklar */}
                <Stack gap={1.2}>
                  {(previewData.options || []).map((opt) => {
                    const isCorrect = previewData.correctLabel === opt.label;
                    return (
                      <Box
                        key={opt.label}
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1.5,
                          p: 1.5,
                          borderRadius: "12px",
                          border: `1.5px solid ${
                            isCorrect
                              ? alpha(ACCENT.success, 0.45)
                              : theme.palette.divider
                          }`,
                          bgcolor: isCorrect
                            ? alpha(ACCENT.success, isDark ? 0.14 : 0.06)
                            : "transparent",
                        }}
                      >
                        <LetterBadge label={opt.label} active={isCorrect} />
                        <Typography
                          sx={{
                            flex: 1,
                            fontSize: "0.95rem",
                            color: "text.primary",
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                          }}
                        >
                          {opt.text || (
                            <Box
                              component="span"
                              sx={{ color: "text.disabled", fontStyle: "italic" }}
                            >
                              (şık metni boş)
                            </Box>
                          )}
                        </Typography>
                        {isCorrect && (
                          <Chip
                            label="DOĞRU"
                            size="small"
                            sx={{
                              height: 22,
                              fontSize: "0.7rem",
                              fontWeight: 800,
                              bgcolor: ACCENT.success,
                              color: "#fff",
                            }}
                          />
                        )}
                      </Box>
                    );
                  })}
                </Stack>

                <Divider sx={{ my: 2.5 }} />

                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    color: "text.disabled",
                    fontSize: "0.78rem",
                  }}
                >
                  <SchoolRoundedIcon fontSize="small" />
                  <Typography sx={{ fontSize: "0.78rem", fontWeight: 600 }}>
                    Bu önizleme, öğrencinin sınav ekranında göreceği gerçek render'dır.
                    Görsel/kod boyutları ve şık tasarımı bire bir aynıdır.
                  </Typography>
                </Box>
              </Box>
            ) : (
              <Typography color="text.secondary">Önizleme verisi yok.</Typography>
            )}
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button
              onClick={() => setPreviewOpen(false)}
              sx={{
                borderRadius: "10px",
                fontWeight: 700,
                textTransform: "none",
              }}
            >
              Kapat
            </Button>
          </DialogActions>
        </Dialog>

        {/* VIEW dialog */}
        <Dialog open={viewOpen} onClose={closeView} maxWidth="md" fullWidth>
          <DialogTitle sx={{ fontWeight: 800 }}>
            Soru Detayı {viewQ?.id ? `— #${viewQ.id}` : ""}
          </DialogTitle>

          <DialogContent dividers>
            {viewLoading ? (
              <Stack direction="row" alignItems="center" gap={1.5}>
                <CircularProgress size={18} />
                <Typography color="text.secondary">Detay yükleniyor...</Typography>
              </Stack>
            ) : (
              <Stack gap={2}>
                <Box>
                  <Typography fontWeight={800} sx={{ mb: 0.8 }}>
                    Soru
                  </Typography>
                  <Typography sx={{ whiteSpace: "pre-wrap" }}>
                    {viewQ?.content || "-"}
                  </Typography>
                </Box>

                {viewQ?.imageUrl && (
                  <Box>
                    <Typography fontWeight={800} sx={{ mb: 0.8 }}>
                      Görsel
                    </Typography>
                    <img
                      src={resolveImageUrl(viewQ.imageUrl)}
                      alt="question"
                      style={{ maxWidth: "100%", borderRadius: 12 }}
                    />
                  </Box>
                )}

                {viewQ?.codeBlock && (
                  <Box>
                    <Typography fontWeight={800} sx={{ mb: 0.8 }}>
                      Kod
                    </Typography>
                    <Box
                      sx={{
                        p: 1.6,
                        borderRadius: "12px",
                        border: `1.5px solid ${theme.palette.divider}`,
                        bgcolor: alpha(theme.palette.text.primary, isDark ? 0.04 : 0.02),
                      }}
                    >
                      <Typography
                        component="pre"
                        sx={{
                          m: 0,
                          overflowX: "auto",
                          whiteSpace: "pre",
                          fontSize: "0.85rem",
                          fontFamily:
                            'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
                        }}
                      >
                        {viewQ.codeBlock}
                      </Typography>
                    </Box>
                  </Box>
                )}

                {Array.isArray(viewQ?.options) && viewQ.options.length > 0 && (
                  <Box>
                    <Typography fontWeight={800} sx={{ mb: 1 }}>
                      Şıklar
                    </Typography>

                    <Stack gap={0.9}>
                      {viewQ.options
                        .slice()
                        .sort(
                          (a, b) =>
                            LABELS.indexOf(a.label) - LABELS.indexOf(b.label)
                        )
                        .map((o) => (
                          <Box
                            key={o.id || o.label}
                            sx={{
                              p: 1.2,
                              borderRadius: "10px",
                              border: `1.5px solid ${
                                o.correct
                                  ? alpha(ACCENT.success, 0.32)
                                  : theme.palette.divider
                              }`,
                              bgcolor: o.correct
                                ? alpha(ACCENT.success, isDark ? 0.16 : 0.08)
                                : "background.paper",
                              display: "flex",
                              alignItems: "flex-start",
                              gap: 1,
                            }}
                          >
                            <LetterBadge label={o.label} active={o.correct} />
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography
                                sx={{
                                  whiteSpace: "pre-wrap",
                                  color: "text.primary",
                                  fontSize: "0.84rem",
                                }}
                              >
                                {o.text || "-"}
                              </Typography>
                            </Box>
                            {o.correct && (
                              <CheckCircleRoundedIcon
                                sx={{ fontSize: 18, color: ACCENT.success, mt: 0.1 }}
                              />
                            )}
                          </Box>
                        ))}
                    </Stack>
                  </Box>
                )}
              </Stack>
            )}
          </DialogContent>

          <DialogActions>
            <Button
              onClick={closeView}
              sx={{ textTransform: "none", fontWeight: 800 }}
            >
              Kapat
            </Button>
          </DialogActions>
        </Dialog>

        {/* EDIT dialog */}
        <Dialog open={editOpen} onClose={closeEdit} maxWidth="md" fullWidth>
          <DialogTitle sx={{ fontWeight: 800 }}>
            Soru Düzenle {editQ?.id ? `— #${editQ.id}` : ""}
          </DialogTitle>

          <DialogContent dividers>
            {editLoading ? (
              <Stack direction="row" alignItems="center" gap={1.5}>
                <CircularProgress size={18} />
                <Typography color="text.secondary">Düzenleme yükleniyor...</Typography>
              </Stack>
            ) : (
              <Stack gap={1.5}>
                <TextField
                  label="Soru içeriği"
                  value={editQ?.content || ""}
                  onChange={(e) =>
                    setEditQ((p) => ({ ...p, content: e.target.value }))
                  }
                  multiline
                  minRows={2}
                  fullWidth
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                />

                <TextField
                  label="Kod bloğu (opsiyonel)"
                  value={editQ?.codeBlock || ""}
                  onChange={(e) =>
                    setEditQ((p) => ({ ...p, codeBlock: e.target.value }))
                  }
                  multiline
                  minRows={4}
                  fullWidth
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                />

                <TextField
                  label="Görsel URL (opsiyonel)"
                  value={editQ?.imageUrl || ""}
                  onChange={(e) =>
                    setEditQ((p) => ({ ...p, imageUrl: e.target.value }))
                  }
                  fullWidth
                  helperText="İstersen burada URL tut; upload ayrı akış olabilir."
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                />

                <Box sx={{ height: 1, bgcolor: "divider", my: 0.4 }} />

                <Typography fontWeight={800}>Şıklar</Typography>

                {editQ?.options?.map((o) => (
                  <TextField
                    key={o.label}
                    label={`${o.label})`}
                    value={o.text}
                    onChange={(e) =>
                      setEditQ((p) => ({
                        ...p,
                        options: p.options.map((x) =>
                          x.label === o.label ? { ...x, text: e.target.value } : x
                        ),
                      }))
                    }
                    fullWidth
                    sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                  />
                ))}

                <Typography fontWeight={800}>Doğru Şık</Typography>
                <RadioGroup
                  row
                  value={editQ?.options?.find((x) => x.correct)?.label || "A"}
                  onChange={(e) => {
                    const v = e.target.value;
                    setEditQ((p) => ({
                      ...p,
                      options: p.options.map((x) => ({
                        ...x,
                        correct: x.label === v,
                      })),
                    }));
                  }}
                >
                  {LABELS.map((l) => (
                    <FormControlLabel
                      key={l}
                      value={l}
                      control={<Radio />}
                      label={l}
                    />
                  ))}
                </RadioGroup>
              </Stack>
            )}
          </DialogContent>

          <DialogActions>
            <Button
              onClick={closeEdit}
              disabled={editSaving}
              sx={{ textTransform: "none", fontWeight: 800 }}
            >
              Vazgeç
            </Button>
            <Button
              variant="contained"
              disableElevation
              onClick={saveEdit}
              disabled={editSaving || editLoading}
              sx={{
                textTransform: "none",
                fontWeight: 800,
                borderRadius: "10px",
              }}
            >
              {editSaving ? (
                <>
                  <CircularProgress size={18} sx={{ mr: 1, color: "white" }} />
                  Kaydediliyor...
                </>
              ) : (
                "Kaydet"
              )}
            </Button>
          </DialogActions>
        </Dialog>

        {/* DELETE confirm */}
        <Dialog open={delOpen} onClose={closeDelete} maxWidth="sm" fullWidth>
          <DialogTitle sx={{ fontWeight: 800 }}>Silinsin mi?</DialogTitle>
          <DialogContent dividers>
            <Typography color="text.secondary" sx={{ whiteSpace: "pre-wrap" }}>
              #{delQ?.id} — {delQ?.content}
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button
              onClick={closeDelete}
              disabled={deleting}
              sx={{ textTransform: "none", fontWeight: 800 }}
            >
              Vazgeç
            </Button>
            <Button
              variant="contained"
              disableElevation
              onClick={confirmDelete}
              disabled={deleting}
              sx={{
                textTransform: "none",
                fontWeight: 800,
                borderRadius: "10px",
              }}
            >
              {deleting ? (
                <>
                  <CircularProgress size={18} sx={{ mr: 1, color: "white" }} />
                  Siliniyor...
                </>
              ) : (
                "Sil"
              )}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Box>
  );
}