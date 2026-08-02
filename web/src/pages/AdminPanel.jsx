// src/pages/AdminPanel.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, clearToken } from "../api/http";

import {
  Box,
  Typography,
  TextField,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Divider,
  Stack,
  Snackbar,
  Alert,
  CircularProgress,
  IconButton,
  Tooltip,
  InputAdornment,
  // ✅ FAZ 3 — Reject dialog için
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import AdminPanelSettingsIcon        from "@mui/icons-material/AdminPanelSettings";
import PersonOutlineIcon             from "@mui/icons-material/PersonOutline";
import BadgeOutlinedIcon             from "@mui/icons-material/BadgeOutlined";
import LockOutlinedIcon              from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon        from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon     from "@mui/icons-material/VisibilityOffOutlined";
import RefreshRoundedIcon            from "@mui/icons-material/RefreshRounded";
import ArrowBackRoundedIcon          from "@mui/icons-material/ArrowBackRounded";
import AddRoundedIcon                from "@mui/icons-material/AddRounded";
import KeyRoundedIcon                from "@mui/icons-material/KeyRounded";
import InfoOutlinedIcon              from "@mui/icons-material/InfoOutlined";
import GroupRoundedIcon              from "@mui/icons-material/GroupRounded";
import SchoolRoundedIcon             from "@mui/icons-material/SchoolRounded";
import SecurityRoundedIcon           from "@mui/icons-material/SecurityRounded";
import AssignmentIndRoundedIcon      from "@mui/icons-material/AssignmentIndRounded";
import ArrowForwardRoundedIcon       from "@mui/icons-material/ArrowForwardRounded";
import LockResetRoundedIcon          from "@mui/icons-material/LockResetRounded";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import CancelOutlinedIcon            from "@mui/icons-material/CancelOutlined";

const ACCENT = {
  navy:      "#0B1F3A",
  navyLight: "#163256",
  amber:     "#E8A020",
  success:   "#1A7F5A",
  warning:   "#D97706",
  danger:    "#C0392B",
  info:      "#1565C0",
};

function normalizeError(e) {
  return (
    e?.response?.data?.message ||
    e?.data?.message ||
    e?.message ||
    `İşlem başarısız. (${e?.status || "?"})`
  );
}

function roleColor(role) {
  if (role === "ADMIN")   return ACCENT.danger;
  if (role === "TEACHER") return ACCENT.info;
  return ACCENT.success;
}

function fmtTime(iso) {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString("tr-TR", {
      day: "2-digit", month: "2-digit", year: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function RoleBadge({ role }) {
  const theme  = useTheme();
  const isDark = theme.palette.mode === "dark";
  const color  = roleColor(role);
  return (
    <Box
      sx={{
        px: 1.4, py: 0.4, borderRadius: "20px",
        bgcolor: alpha(color, isDark ? 0.2 : 0.1),
        border: `1.5px solid ${alpha(color, isDark ? 0.45 : 0.35)}`,
        display: "inline-flex",
      }}
    >
      <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color, letterSpacing: "0.07em", textTransform: "uppercase" }}>
        {role}
      </Typography>
    </Box>
  );
}

function InfoRow({ icon, title, desc }) {
  return (
    <Box
      sx={{
        display: "flex", gap: 1.5,
        px: 1.5, py: 1.2,
        borderRadius: "9px",
        "&:hover": { bgcolor: (t) => alpha(t.palette.text.primary, t.palette.mode === "dark" ? 0.05 : 0.03) },
      }}
    >
      <Box sx={{ color: "text.disabled", flexShrink: 0, mt: "2px" }}>{icon}</Box>
      <Box>
        <Typography sx={{ fontWeight: 700, fontSize: "0.83rem", color: "text.primary", mb: 0.2 }}>
          {title}
        </Typography>
        <Typography sx={{ fontSize: "0.77rem", color: "text.secondary", lineHeight: 1.6 }}>
          {desc}
        </Typography>
      </Box>
    </Box>
  );
}

export default function AdminPanel() {
  const nav    = useNavigate();
  const theme  = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [me,         setMe]         = useState(null);
  const [loadingMe,  setLoadingMe]  = useState(true);

  // ✅ Form state - role'a göre dinamik
  const [username,      setUsername]      = useState("");
  const [studentNumber, setStudentNumber] = useState("");
  const [fullName,      setFullName]      = useState("");
  const [password,      setPassword]      = useState("123456");
  const [showPw,        setShowPw]        = useState(false);
  const [role,          setRole]          = useState("STUDENT");
  const [submitting,    setSubmitting]    = useState(false);

  // ✅ YENİ - Şifre sıfırlama talepleri
  const [pendingResets,     setPendingResets]     = useState([]);
  const [loadingResets,     setLoadingResets]     = useState(false);
  const [processingResetId, setProcessingResetId] = useState(null);

  // ✅ FAZ 3 — Reddet dialog state'i
  const [rejectTarget,     setRejectTarget]     = useState(null);
  const [rejectNote,       setRejectNote]       = useState("");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const [snack, setSnack] = useState({ open: false, severity: "success", text: "" });

  const usernameRef      = useRef(null);
  const studentNumberRef = useRef(null);
  const openSnack        = (severity, text) => setSnack({ open: true, severity, text });

  const isStudentRole = role === "STUDENT";

  async function loadMe() {
    try {
      setLoadingMe(true);
      const data = await api.get("/api/users/me");
      setMe(data);
      if (data?.role !== "ADMIN") nav("/dashboard", { replace: true });
    } catch {
      clearToken();
      nav("/login", { replace: true });
    } finally {
      setLoadingMe(false);
    }
  }

  async function loadPendingResets() {
    try {
      setLoadingResets(true);
      const data = await api.get("/api/admin/password-resets");
      setPendingResets(Array.isArray(data) ? data : []);
    } catch (e) {
      // Liste çekimi kritik değil - me yüklemesi başarılıysa sayfa açık kalsın
      console.error("loadPendingResets failed:", e);
    } finally {
      setLoadingResets(false);
    }
  }

  useEffect(() => {
    loadMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // me yüklendiğinde talepleri de çek
  useEffect(() => {
    if (me?.role === "ADMIN") {
      loadPendingResets();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  const canSubmit = useMemo(() => {
    if (!password || password.length < 4) return false;
    if (!role) return false;
    if (isStudentRole) {
      return !!studentNumber.trim();
    }
    return !!username.trim();
  }, [username, studentNumber, password, role, isStudentRole]);

  function resetForm() {
    setUsername("");
    setStudentNumber("");
    setFullName("");
    setPassword("123456");
    setTimeout(() => {
      if (isStudentRole) studentNumberRef.current?.focus?.();
      else usernameRef.current?.focus?.();
    }, 50);
  }

  async function createUser(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      // ✅ Role'a göre payload değişiyor
      const payload = isStudentRole
        ? {
            studentNumber: studentNumber.trim(),
            fullName: fullName.trim() || null,
            password,
            role: "STUDENT",
          }
        : {
            username: username.trim(),
            password,
            role,
          };

      await api.post("/api/admin/users", payload);
      openSnack("success", "Kullanıcı oluşturuldu ✅");
      resetForm();
    } catch (e2) {
      const status = e2?.status || e2?.response?.status;
      if (status === 409)      openSnack("error", e2.message || "Bu kullanıcı/öğrenci numarası zaten kayıtlı (409).");
      else if (status === 401) { openSnack("warning", "Oturum süren dolmuş olabilir. Tekrar giriş yap."); clearToken(); nav("/login", { replace: true }); }
      else if (status === 403) { openSnack("error", "Bu işlem için yetkin yok (403)."); nav("/dashboard", { replace: true }); }
      else                       openSnack("error", normalizeError(e2));
    } finally {
      setSubmitting(false);
    }
  }

  async function approveReset(id) {
    setProcessingResetId(id);
    try {
      await api.post(`/api/admin/password-resets/${id}/approve`);
      openSnack("success", "Şifre 123456'ya sıfırlandı ✅");
      await loadPendingResets();
    } catch (e) {
      openSnack("error", normalizeError(e));
    } finally {
      setProcessingResetId(null);
    }
  }

  // ✅ FAZ 3 — Reddet akışı: dialog aç → not yaz → onayla
  function openRejectDialog(item) {
    setRejectTarget(item);
    setRejectNote("");
  }

  function closeRejectDialog() {
    if (rejectSubmitting) return; // ortada submit varken kapatma
    setRejectTarget(null);
    setRejectNote("");
  }

  async function confirmReject() {
    if (!rejectTarget) return;
    const id = rejectTarget.id;
    setRejectSubmitting(true);
    setProcessingResetId(id);
    try {
      // note opsiyonel — boşsa boş body gönder
      const payload = rejectNote.trim() ? { note: rejectNote.trim() } : {};
      await api.post(`/api/admin/password-resets/${id}/reject`, payload);
      openSnack("info", "Talep reddedildi");
      setRejectTarget(null);
      setRejectNote("");
      await loadPendingResets();
    } catch (e) {
      openSnack("error", normalizeError(e));
    } finally {
      setRejectSubmitting(false);
      setProcessingResetId(null);
    }
  }

  if (loadingMe) {
    return (
      <Box sx={{ minHeight: "100vh", bgcolor: "background.default", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 2 }}>
        <CircularProgress color="primary" />
        <Typography color="text.secondary" sx={{ fontWeight: 600 }}>Yükleniyor...</Typography>
      </Box>
    );
  }
  if (!me || me.role !== "ADMIN") return null;

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box sx={{ maxWidth: 1100, mx: "auto", px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>

        {/* BAŞLIK BANDI */}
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
              bgcolor: isDark ? alpha(ACCENT.navy, 0.95) : ACCENT.navy,
              px: { xs: 3, md: 5 }, py: { xs: 3, md: 4 },
              position: "relative", overflow: "hidden",
            }}
          >
            <Box sx={{ position: "absolute", right: -60,  top: -60,    width: 280, height: 280, borderRadius: "50%", border: `1px solid ${alpha("#fff", 0.06)}`, pointerEvents: "none" }} />
            <Box sx={{ position: "absolute", right: 40,   top: -100,   width: 220, height: 220, borderRadius: "50%", border: `1px solid ${alpha("#fff", 0.04)}`, pointerEvents: "none" }} />
            <Box sx={{ position: "absolute", right: -20,  bottom: -80, width: 200, height: 200, borderRadius: "50%", bgcolor: alpha(ACCENT.amber, 0.07), pointerEvents: "none" }} />

            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", sm: "center" }}
              gap={2.5}
              sx={{ position: "relative" }}
            >
              <Stack direction="row" gap={2} alignItems="center">
                <Box
                  sx={{
                    width: 52, height: 52, borderRadius: "13px",
                    bgcolor: alpha("#fff", 0.1),
                    border: `1.5px solid ${alpha("#fff", 0.2)}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", flexShrink: 0,
                  }}
                >
                  <AdminPanelSettingsIcon sx={{ fontSize: 26 }} />
                </Box>
                <Box>
                  <Typography sx={{ color: alpha("#fff", 0.5), fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", mb: 0.4 }}>
                    Çevrimiçi Sınav Sistemi
                  </Typography>
                  <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: { xs: "1.3rem", md: "1.7rem" }, lineHeight: 1.1 }}>
                    Admin Panel
                  </Typography>
                  <Typography sx={{ color: alpha("#fff", 0.5), fontSize: "0.82rem", mt: 0.5 }}>
                    Kullanıcı oluştur · Rol ata · Yüz kayıt onayı · Şifre talepleri
                  </Typography>
                </Box>
              </Stack>

              <Stack direction="row" gap={1.2} alignItems="center" flexShrink={0}>
                <Tooltip title="Yenile">
                  <IconButton
                    onClick={() => { loadMe(); loadPendingResets(); }}
                    sx={{
                      border: `1.5px solid ${alpha("#fff", 0.22)}`,
                      borderRadius: "10px", color: alpha("#fff", 0.75),
                      "&:hover": { bgcolor: alpha("#fff", 0.1), color: "#fff" },
                    }}
                  >
                    <RefreshRoundedIcon />
                  </IconButton>
                </Tooltip>
                <Button
                  variant="outlined"
                  startIcon={<ArrowBackRoundedIcon sx={{ fontSize: 16 }} />}
                  onClick={() => nav("/dashboard")}
                  sx={{
                    textTransform: "none", borderRadius: "10px", fontWeight: 700, fontSize: "0.83rem",
                    borderColor: alpha("#fff", 0.28), color: alpha("#fff", 0.85), px: 2,
                    "&:hover": { borderColor: alpha("#fff", 0.55), bgcolor: alpha("#fff", 0.08) },
                  }}
                >
                  Dashboard
                </Button>
              </Stack>
            </Stack>
          </Box>

          <Box
            sx={{
              bgcolor: "background.paper",
              borderTop: `3px solid ${ACCENT.amber}`,
              px: { xs: 3, md: 5 }, py: 2,
              display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              <Box
                sx={{
                  width: 38, height: 38, borderRadius: "9px",
                  bgcolor: alpha(ACCENT.danger, isDark ? 0.18 : 0.08),
                  border: `1.5px solid ${alpha(ACCENT.danger, 0.25)}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: ACCENT.danger,
                }}
              >
                <SecurityRoundedIcon sx={{ fontSize: 18 }} />
              </Box>
              <Box>
                <Typography sx={{ fontSize: "0.68rem", fontWeight: 700, color: "text.disabled", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                  Giriş Yapan
                </Typography>
                <Typography sx={{ fontSize: "0.92rem", fontWeight: 800, color: "text.primary", lineHeight: 1.2 }}>
                  {me.username}
                </Typography>
              </Box>
            </Box>
            <RoleBadge role="ADMIN" />
          </Box>
        </Box>

        {/* ANA İÇERİK */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 340px" },
            gap: 2.5,
            alignItems: "start",
          }}
        >
          {/* SOL: Form */}
          <Box
            sx={{
              bgcolor: "background.paper",
              borderRadius: "14px",
              border: `1.5px solid ${theme.palette.divider}`,
              overflow: "hidden",
              boxShadow: isDark ? `0 2px 12px ${alpha("#000", 0.35)}` : `0 2px 10px ${alpha(ACCENT.navy, 0.06)}`,
            }}
          >
            <Box
              sx={{
                px: 3, py: 2,
                borderBottom: `1.5px solid ${theme.palette.divider}`,
                bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
                display: "flex", alignItems: "center", gap: 1.5,
              }}
            >
              <Box
                sx={{
                  width: 34, height: 34, borderRadius: "9px",
                  bgcolor: alpha(ACCENT.navy, isDark ? 0.2 : 0.08),
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: isDark ? alpha("#fff", 0.8) : ACCENT.navy,
                }}
              >
                <AddRoundedIcon sx={{ fontSize: 18 }} />
              </Box>
              <Box>
                <Typography sx={{ fontWeight: 800, fontSize: "0.95rem", color: "text.primary" }}>
                  Yeni Kullanıcı Oluştur
                </Typography>
                <Typography sx={{ fontSize: "0.75rem", color: "text.secondary", mt: 0.2 }}>
                  {isStudentRole
                    ? "Öğrenci numarası benzersiz olmalı. Aynı isimde öğrenciler olabilir."
                    : "Username benzersiz olmalı. Şifreyi test için 123456 bırakabilirsin."}
                </Typography>
              </Box>
            </Box>

            <Box
              component="form"
              onSubmit={createUser}
              sx={{ px: 3, py: 3, display: "grid", gap: 2.2 }}
            >
              {/* ===== ROLE-BAZLI ALANLAR ===== */}
              {isStudentRole ? (
                <>
                  {/* AD SOYAD (opsiyonel) */}
                  <TextField
                    label="Ad Soyad"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="örnek: Ahmet Yılmaz"
                    fullWidth
                    helperText="Opsiyonel — aynı isimde öğrenciler olabilir"
                    sx={fieldSx}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <PersonOutlineIcon fontSize="small" sx={{ color: "text.disabled" }} />
                        </InputAdornment>
                      ),
                    }}
                  />

                  {/* ÖĞRENCİ NUMARASI (zorunlu) */}
                  <TextField
                    inputRef={studentNumberRef}
                    label="Öğrenci Numarası"
                    value={studentNumber}
                    onChange={(e) => setStudentNumber(e.target.value)}
                    placeholder="örnek: 220511001"
                    required
                    fullWidth
                    helperText="Login için kullanılır. Sadece harf ve rakam."
                    sx={fieldSx}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <BadgeOutlinedIcon fontSize="small" sx={{ color: "text.disabled" }} />
                        </InputAdornment>
                      ),
                    }}
                  />
                </>
              ) : (
                <TextField
                  inputRef={usernameRef}
                  label="Kullanıcı Adı"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={role === "TEACHER" ? "örnek: teacher_ali_01" : "örnek: admin_yucel"}
                  required
                  fullWidth
                  sx={fieldSx}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonOutlineIcon fontSize="small" sx={{ color: "text.disabled" }} />
                      </InputAdornment>
                    ),
                  }}
                />
              )}

              {/* ŞİFRE */}
              <TextField
                label="Şifre"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type={showPw ? "text" : "password"}
                required
                fullWidth
                helperText="Minimum 6 karakter (test için 123456 ideal)"
                sx={fieldSx}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlinedIcon fontSize="small" sx={{ color: "text.disabled" }} />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title={showPw ? "Gizle" : "Göster"}>
                        <IconButton onClick={() => setShowPw((s) => !s)} edge="end" size="small">
                          {showPw
                            ? <VisibilityOffOutlinedIcon fontSize="small" />
                            : <VisibilityOutlinedIcon   fontSize="small" />
                          }
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />

              <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
                <Box
                  onClick={() => setPassword("123456")}
                  sx={{
                    display: "inline-flex", alignItems: "center", gap: 0.8,
                    px: 1.5, py: 0.6, borderRadius: "8px",
                    border: `1.5px solid ${theme.palette.divider}`,
                    bgcolor: "background.paper",
                    cursor: "pointer", transition: "all 0.18s",
                    "&:hover": { borderColor: ACCENT.amber, bgcolor: alpha(ACCENT.amber, 0.06) },
                  }}
                >
                  <KeyRoundedIcon sx={{ fontSize: 14, color: "text.disabled" }} />
                  <Typography sx={{ fontSize: "0.77rem", fontWeight: 700, color: "text.secondary" }}>
                    Varsayılan: 123456
                  </Typography>
                </Box>
                <RoleBadge role={role} />
              </Stack>

              {/* ROL */}
              <FormControl fullWidth sx={fieldSx}>
                <InputLabel id="role-label">Rol</InputLabel>
                <Select
                  labelId="role-label"
                  value={role}
                  label="Rol"
                  onChange={(e) => setRole(e.target.value)}
                >
                  <MenuItem value="STUDENT">STUDENT</MenuItem>
                  <MenuItem value="TEACHER">TEACHER</MenuItem>
                  <MenuItem value="ADMIN">ADMIN</MenuItem>
                </Select>
              </FormControl>

              <Divider />

              <Stack direction="row" gap={1.2} flexWrap="wrap">
                <Button
                  type="submit"
                  variant="contained"
                  disabled={submitting || !canSubmit}
                  startIcon={!submitting ? <AddRoundedIcon /> : null}
                  sx={{
                    borderRadius: "10px", fontWeight: 800,
                    textTransform: "none", fontSize: "0.9rem",
                    px: 3, py: 1.2,
                    bgcolor: isDark ? alpha(ACCENT.navy, 0.85) : ACCENT.navy,
                    boxShadow: "none", color: "#fff",
                    "&:hover": { bgcolor: isDark ? alpha(ACCENT.navy, 0.65) : ACCENT.navyLight, boxShadow: "none" },
                    "&:disabled": { bgcolor: alpha(theme.palette.text.primary, 0.1), color: alpha(theme.palette.text.primary, 0.3) },
                  }}
                >
                  {submitting ? (
                    <Stack direction="row" alignItems="center" gap={1}>
                      <CircularProgress size={16} sx={{ color: "#fff" }} />
                      <span>Oluşturuluyor...</span>
                    </Stack>
                  ) : "Kullanıcı Oluştur"}
                </Button>

                <Button
                  variant="outlined"
                  onClick={resetForm}
                  sx={{
                    borderRadius: "10px", fontWeight: 700,
                    textTransform: "none", fontSize: "0.85rem",
                    borderColor: theme.palette.divider, color: "text.secondary",
                    "&:hover": { borderColor: "text.primary", color: "text.primary" },
                  }}
                >
                  Temizle
                </Button>
              </Stack>
            </Box>
          </Box>

          {/* SAĞ: Yüz Kayıt Onayları + Şifre Talepleri + İpuçları + Hata kodları */}
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>

            {/* Yüz Kayıt Moderasyonu */}
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "14px",
                border: `1.5px solid ${alpha(ACCENT.amber, 0.4)}`,
                overflow: "hidden",
                boxShadow: isDark ? `0 2px 12px ${alpha("#000", 0.35)}` : `0 2px 10px ${alpha(ACCENT.amber, 0.12)}`,
              }}
            >
              <Box
                sx={{
                  px: 2.5, py: 1.8,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  bgcolor: alpha(ACCENT.amber, isDark ? 0.1 : 0.05),
                  display: "flex", alignItems: "center", gap: 1.2,
                }}
              >
                <AssignmentIndRoundedIcon sx={{ fontSize: 20, color: ACCENT.amber }} />
                <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary" }}>
                  Yüz Kayıt Onayları
                </Typography>
              </Box>
              <Box sx={{ p: 2 }}>
                <Typography sx={{ fontSize: "0.78rem", color: "text.secondary", mb: 1.5, lineHeight: 1.6 }}>
                  Öğrencilerin kimlik kartı + selfie başvurularını inceleyip onaylayın
                  veya reddedin. Onaylanmamış öğrenciler sınava giremez.
                </Typography>
                <Button
                  fullWidth
                  variant="contained"
                  endIcon={<ArrowForwardRoundedIcon />}
                  onClick={() => nav("/admin/face-enrollments")}
                  sx={{
                    textTransform: "none",
                    borderRadius: "10px",
                    fontWeight: 800,
                    fontSize: "0.85rem",
                    bgcolor: ACCENT.amber,
                    color: "#fff",
                    boxShadow: "none",
                    "&:hover": { bgcolor: "#C58812", boxShadow: "none" },
                  }}
                >
                  Onayları Görüntüle
                </Button>
              </Box>
            </Box>

            {/* ✅ YENİ - Bekleyen Şifre Talepleri */}
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "14px",
                border: `1.5px solid ${alpha(ACCENT.info, 0.4)}`,
                overflow: "hidden",
                boxShadow: isDark ? `0 2px 12px ${alpha("#000", 0.35)}` : `0 2px 10px ${alpha(ACCENT.info, 0.10)}`,
              }}
            >
              <Box
                sx={{
                  px: 2.5, py: 1.8,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  bgcolor: alpha(ACCENT.info, isDark ? 0.12 : 0.06),
                  display: "flex", alignItems: "center", gap: 1.2,
                }}
              >
                <LockResetRoundedIcon sx={{ fontSize: 20, color: ACCENT.info }} />
                <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary", flex: 1 }}>
                  Şifre Sıfırlama Talepleri
                </Typography>
                <Tooltip title="Yenile">
                  <IconButton size="small" onClick={loadPendingResets} disabled={loadingResets}>
                    {loadingResets
                      ? <CircularProgress size={14} />
                      : <RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                  </IconButton>
                </Tooltip>
              </Box>

              <Box sx={{ p: 1.5 }}>
                {pendingResets.length === 0 && !loadingResets && (
                  <Typography sx={{ fontSize: "0.78rem", color: "text.secondary", textAlign: "center", py: 2, lineHeight: 1.6 }}>
                    Bekleyen talep yok.
                  </Typography>
                )}

                {pendingResets.map((item) => (
                  <Box
                    key={item.id}
                    sx={{
                      px: 1.2, py: 1.2, mb: 1,
                      borderRadius: "10px",
                      border: `1px solid ${theme.palette.divider}`,
                      bgcolor: alpha(theme.palette.text.primary, isDark ? 0.04 : 0.02),
                    }}
                  >
                    <Stack direction="row" alignItems="flex-start" gap={1} sx={{ mb: 1 }}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: "0.82rem", color: "text.primary", overflowWrap: "anywhere" }}>
                          {item.fullName || item.username}
                        </Typography>
                        <Typography sx={{ fontSize: "0.72rem", color: "text.secondary", mt: 0.2 }}>
                          {item.role === "STUDENT" && item.studentNumber
                            ? `No: ${item.studentNumber}`
                            : `@${item.username}`}
                        </Typography>
                        <Typography sx={{ fontSize: "0.68rem", color: "text.disabled", mt: 0.3 }}>
                          {fmtTime(item.requestedAt)}
                        </Typography>
                      </Box>
                      <RoleBadge role={item.role} />
                    </Stack>

                    <Stack direction="row" gap={0.8}>
                      <Button
                        size="small"
                        variant="contained"
                        disabled={processingResetId === item.id}
                        startIcon={<CheckCircleOutlineRoundedIcon sx={{ fontSize: 16 }} />}
                        onClick={() => approveReset(item.id)}
                        sx={{
                          flex: 1, textTransform: "none", fontWeight: 800, fontSize: "0.74rem",
                          borderRadius: "8px", py: 0.6, boxShadow: "none",
                          bgcolor: ACCENT.success,
                          "&:hover": { bgcolor: "#136B4A", boxShadow: "none" },
                        }}
                      >
                        Onayla
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={processingResetId === item.id}
                        startIcon={<CancelOutlinedIcon sx={{ fontSize: 16 }} />}
                        onClick={() => openRejectDialog(item)}
                        sx={{
                          flex: 1, textTransform: "none", fontWeight: 800, fontSize: "0.74rem",
                          borderRadius: "8px", py: 0.6,
                          borderColor: alpha(ACCENT.danger, 0.4), color: ACCENT.danger,
                          "&:hover": { borderColor: ACCENT.danger, bgcolor: alpha(ACCENT.danger, 0.05) },
                        }}
                      >
                        Reddet
                      </Button>
                    </Stack>
                  </Box>
                ))}

                <Typography sx={{ fontSize: "0.7rem", color: "text.disabled", mt: 1, lineHeight: 1.5, px: 0.5 }}>
                  Onaylanan talep şifreyi <b>123456</b>'ya sıfırlar. Kullanıcı tekrar girip kendi şifresini değiştirebilir.
                </Typography>
              </Box>
            </Box>

            {/* Kullanıcı Adı / Numara Formatı */}
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "14px",
                border: `1.5px solid ${theme.palette.divider}`,
                overflow: "hidden",
                boxShadow: isDark ? `0 2px 12px ${alpha("#000", 0.35)}` : `0 2px 10px ${alpha(ACCENT.navy, 0.06)}`,
              }}
            >
              <Box
                sx={{
                  px: 2.5, py: 1.8,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary" }}>
                  Format Bilgisi
                </Typography>
              </Box>
              <Box sx={{ p: 1.5 }}>
                <InfoRow icon={<SchoolRoundedIcon sx={{ fontSize: 17 }} />} title="Teacher" desc="teacher_ali_01 — kullanıcı adıyla giriş yapar" />
                <InfoRow icon={<GroupRoundedIcon sx={{ fontSize: 17 }} />} title="Student" desc="Öğrenci numarasıyla giriş yapar (örn. 220511001). Ad serbest." />
                <InfoRow icon={<SecurityRoundedIcon sx={{ fontSize: 17 }} />} title="Admin" desc="Admin rolünü dikkatli ata — tam sistem yetkisi verir" />
              </Box>
            </Box>

            {/* Hata Kodları */}
            <Box
              sx={{
                bgcolor: "background.paper",
                borderRadius: "14px",
                border: `1.5px solid ${theme.palette.divider}`,
                overflow: "hidden",
                boxShadow: isDark ? `0 2px 12px ${alpha("#000", 0.35)}` : `0 2px 10px ${alpha(ACCENT.navy, 0.06)}`,
              }}
            >
              <Box
                sx={{
                  px: 2.5, py: 1.8,
                  borderBottom: `1.5px solid ${theme.palette.divider}`,
                  bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: "0.88rem", color: "text.primary" }}>
                  Hata Kodları
                </Typography>
              </Box>
              <Box sx={{ p: 2 }}>
                {[
                  { code: "409", label: "Çakışma", desc: "Aynı username/öğrenci no zaten kayıtlı", color: ACCENT.warning },
                  { code: "401", label: "Oturum",  desc: "Token süresi dolmuş, tekrar giriş",     color: ACCENT.danger  },
                  { code: "403", label: "Yetki",   desc: "Bu işlem için admin yetkisi gerek",     color: ACCENT.danger  },
                ].map((item) => (
                  <Box
                    key={item.code}
                    sx={{
                      display: "flex", alignItems: "flex-start", gap: 1.5,
                      py: 1, borderBottom: `1px solid ${theme.palette.divider}`,
                      "&:last-of-type": { borderBottom: "none" },
                    }}
                  >
                    <Box
                      sx={{
                        px: 1, py: 0.2, borderRadius: "5px",
                        bgcolor: alpha(item.color, isDark ? 0.2 : 0.1),
                        border: `1.5px solid ${alpha(item.color, 0.35)}`,
                        flexShrink: 0,
                      }}
                    >
                      <Typography sx={{ fontSize: "0.7rem", fontWeight: 800, color: item.color }}>
                        {item.code}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: "text.primary" }}>
                        {item.label}
                      </Typography>
                      <Typography sx={{ fontSize: "0.73rem", color: "text.secondary" }}>
                        {item.desc}
                      </Typography>
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>

            <Box
              sx={{
                display: "flex", gap: 1.2, px: 2, py: 1.5,
                borderRadius: "10px",
                bgcolor: alpha(theme.palette.text.primary, isDark ? 0.07 : 0.04),
                border: `1px solid ${theme.palette.divider}`,
              }}
            >
              <InfoOutlinedIcon sx={{ fontSize: 17, color: "text.secondary", flexShrink: 0, mt: "1px" }} />
              <Typography sx={{ color: "text.secondary", fontSize: "0.76rem", lineHeight: 1.6 }}>
                Backend hata mesajı varsa snackbar'da gösterilir. 409 → aynı kullanıcı, 401 → token, 403 → yetki.
              </Typography>
            </Box>

          </Box>
        </Box>

        <Box sx={{ height: 48 }} />
      </Box>

      {/* ════════════════════════════════════════════════════════════
          ✅ FAZ 3 — Şifre Sıfırlama Reddetme Dialog'u
          Admin "Reddet" basınca açılır, opsiyonel not ile gönderilir.
          Backend PasswordResetService.reject(id, admin, note) zaten
          note parametresini destekliyor — şimdi UI'da da kullanıyoruz.
          ════════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(rejectTarget)}
        onClose={closeRejectDialog}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          Şifre Sıfırlama Talebini Reddet
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            <strong>{rejectTarget?.fullName || rejectTarget?.username}</strong>{" "}
            adlı kullanıcının şifre sıfırlama talebini reddetmek üzeresiniz.
            İsterseniz red sebebini aşağıya yazabilirsiniz (opsiyonel).
          </Typography>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={2}
            maxRows={5}
            label="Red sebebi (opsiyonel)"
            placeholder="Örn: Kimlik doğrulanamadı, talep şüpheli."
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            inputProps={{ maxLength: 500 }}
            helperText={`${rejectNote.length}/500`}
            disabled={rejectSubmitting}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            variant="text"
            onClick={closeRejectDialog}
            disabled={rejectSubmitting}
            sx={{ textTransform: "none", fontWeight: 700 }}
          >
            Vazgeç
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={confirmReject}
            disabled={rejectSubmitting}
            startIcon={
              rejectSubmitting ? <CircularProgress size={14} sx={{ color: "#fff" }} /> : <CancelOutlinedIcon />
            }
            sx={{ textTransform: "none", fontWeight: 700 }}
          >
            {rejectSubmitting ? "Reddediliyor..." : "Reddet"}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snack.open}
        autoHideDuration={3200}
        onClose={() => setSnack((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Alert
          onClose={() => setSnack((s) => ({ ...s, open: false }))}
          severity={snack.severity}
          variant="filled"
          sx={{ fontWeight: 800 }}
        >
          {snack.text}
        </Alert>
      </Snackbar>
    </Box>
  );
}

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    borderRadius: "10px",
  },
};