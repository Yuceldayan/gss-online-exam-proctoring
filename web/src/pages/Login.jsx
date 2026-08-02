// src/pages/Login.jsx
//
// HAFTA 8 GÜNCELLEMELERİ:
//   - Sağ üstte dil seçici menü (🇹🇷/🇬🇧) — tema toggle yanında
//   - useTranslation hook'undan i18n da çekiliyor (changeLanguage için)

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, setToken, decodeRoleFromJwt, decodeJwtPayload } from "../api/http";

import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  InputAdornment,
  IconButton,
  Divider,
  Chip,
  Stack,
  Link as MuiLink,
  Tooltip,
  Menu,
  MenuItem,
  alpha,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";

import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";

// Dil seçenekleri
const LANGUAGES = [
  { code: "tr", flag: "🇹🇷", label: "Türkçe" },
  { code: "en", flag: "🇬🇧", label: "English" },
];

function extractToken(payload) {
  if (typeof payload === "string") return payload.replaceAll('"', "").trim() || "";

  if (payload && typeof payload === "object") {
    const t =
      payload.token ||
      payload.accessToken ||
      payload.jwt ||
      payload.data?.token ||
      payload.data?.accessToken;

    if (typeof t === "string") return t.replaceAll('"', "").trim();
  }
  return "";
}

function extractErrorMessageImpl(e, fallback) {
  const msg =
    e?.response?.data?.message ||
    e?.data?.message ||
    e?.message ||
    e?.toString?.();

  if (typeof msg === "string" && msg.trim()) return msg;
  return fallback;
}

export default function Login({ mode, toggleTheme }) {
  const nav = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { t, i18n } = useTranslation();

  // ✅ YENİ - dil seçici state'i
  const [langMenuAnchor, setLangMenuAnchor] = useState(null);
  const currentLang = i18n.language?.split("-")[0] || "tr";
  const currentLangMeta = LANGUAGES.find((l) => l.code === currentLang) || LANGUAGES[0];

  const [username, setUsername] = useState("admin_test1");
  const [password, setPassword] = useState("123456");
  const [showPw, setShowPw] = useState(false);

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const [touched, setTouched] = useState({ u: false, p: false });
  const [capsOn, setCapsOn] = useState(false);

  const background = useMemo(() => {
    if (isDark) {
      return (
        "radial-gradient(1000px 520px at 18% 18%, rgba(37,99,235,0.18), transparent 60%)," +
        "radial-gradient(900px 520px at 82% 20%, rgba(14,165,233,0.10), transparent 55%)," +
        "linear-gradient(180deg, #0B1220 0%, #070B12 100%)"
      );
    }
    return (
      "radial-gradient(1000px 520px at 18% 18%, rgba(37,99,235,0.10), transparent 60%)," +
      "radial-gradient(900px 520px at 82% 20%, rgba(14,165,233,0.08), transparent 55%)," +
      "linear-gradient(180deg, #F7FAFF 0%, #EEF3FF 100%)"
    );
  }, [isDark]);

  const usernameErr = useMemo(() => {
    if (!touched.u) return "";
    if (!username.trim()) return t("login.errors.usernameRequired");
    if (username.trim().length < 3) return t("login.errors.usernameMin");
    return "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, touched.u, t]);

  const passwordErr = useMemo(() => {
    if (!touched.p) return "";
    if (!password) return t("login.errors.passwordRequired");
    if (password.length < 4) return t("login.errors.passwordShort");
    return "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [password, touched.p, t]);

  const canSubmit = useMemo(() => {
    return !!username.trim() && !!password && !usernameErr && !passwordErr && !loading;
  }, [username, password, usernameErr, passwordErr, loading]);

  useEffect(() => {
    setErr("");
  }, []);

  // ✅ YENİ - dil değiştir
  function changeLanguage(code) {
    i18n.changeLanguage(code);
    setLangMenuAnchor(null);
  }

  async function handleLogin(e) {
    e.preventDefault();
    setErr("");
    setTouched({ u: true, p: true });

    if (!username.trim() || !password) return;

    setLoading(true);

    try {
      const resp = await api.post("/api/auth/login", { username: username.trim(), password });
      const token = extractToken(resp);
      if (!token) throw new Error(t("login.errors.tokenError"));

      setToken(token);

      const role = decodeRoleFromJwt(token);
      const payload = decodeJwtPayload(token);

      localStorage.setItem(
        "me",
        JSON.stringify({
          username: username.trim(),
          role,
          id: payload?.userId || payload?.id || null,
        })
      );

      if (role === "ADMIN") nav("/admin", { replace: true });
      else nav("/dashboard", { replace: true });
    } catch (e2) {
      setErr(extractErrorMessageImpl(e2, t("login.errors.loginFailed")));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ position: "fixed", inset: 0, display: "grid", placeItems: "center", px: 2, background }}>
      <Paper
        elevation={0}
        sx={{
          width: "100%",
          maxWidth: 560,
          borderRadius: 3.2,
          p: { xs: 3, sm: 4 },
          bgcolor: "background.paper",
          color: "text.primary",
          border: "1px solid",
          borderColor: "divider",
          boxShadow: isDark ? "0 18px 55px rgba(0,0,0,0.55)" : "0 12px 32px rgba(15,23,42,0.10)",
        }}
      >
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2}>
          <Stack direction="row" alignItems="center" gap={1.25}>
            <Box
              sx={{
                width: 42,
                height: 42,
                borderRadius: 2,
                display: "grid",
                placeItems: "center",
                bgcolor: isDark ? "rgba(37,99,235,0.20)" : "rgba(37,99,235,0.12)",
                border: "1px solid",
                borderColor: "divider",
                fontWeight: 950,
                letterSpacing: 0.5,
              }}
            >
              GSS
            </Box>

            <Box>
              <Typography variant="h5" fontWeight={950} sx={{ lineHeight: 1.1 }}>
                {t("login.title")}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
                {t("login.subtitle")}
              </Typography>

              <Stack direction="row" gap={1} sx={{ mt: 1 }}>
                <Chip size="small" icon={<ShieldOutlinedIcon fontSize="small" />} label="JWT Auth" variant="outlined" />
                <Chip size="small" label="v1" variant="outlined" />
              </Stack>
            </Box>
          </Stack>

          {/* ═══ DİL + TEMA TOGGLE ═══ */}
          <Stack direction="row" gap={1}>
            {/* ✅ YENİ - Dil seçici */}
            <Tooltip title={t("nav.language")}>
              <IconButton
                onClick={(e) => setLangMenuAnchor(e.currentTarget)}
                sx={{
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                  fontSize: 18,
                  lineHeight: 1,
                  width: 40,
                  height: 40,
                }}
              >
                <Box sx={{ fontSize: 18, lineHeight: 1 }}>{currentLangMeta.flag}</Box>
              </IconButton>
            </Tooltip>

            <Menu
              anchorEl={langMenuAnchor}
              open={Boolean(langMenuAnchor)}
              onClose={() => setLangMenuAnchor(null)}
              transformOrigin={{ horizontal: "right", vertical: "top" }}
              anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
              PaperProps={{
                sx: {
                  mt: 1,
                  minWidth: 180,
                  borderRadius: 2.5,
                  border: 1,
                  borderColor: "divider",
                },
              }}
            >
              {LANGUAGES.map((lang) => (
                <MenuItem
                  key={lang.code}
                  selected={currentLang === lang.code}
                  onClick={() => changeLanguage(lang.code)}
                  sx={{
                    mx: 1,
                    my: 0.3,
                    borderRadius: 1.5,
                    py: 1,
                    "&.Mui-selected": {
                      bgcolor: alpha(theme.palette.primary.main, 0.1),
                      "&:hover": { bgcolor: alpha(theme.palette.primary.main, 0.15) },
                    },
                  }}
                >
                  <Box sx={{ fontSize: 18, mr: 1.5 }}>{lang.flag}</Box>
                  <Typography sx={{ flex: 1, fontWeight: 600, fontSize: 14 }}>
                    {lang.label}
                  </Typography>
                  {currentLang === lang.code && (
                    <CheckRoundedIcon fontSize="small" sx={{ color: "primary.main", ml: 1 }} />
                  )}
                </MenuItem>
              ))}
            </Menu>

            {/* Tema toggle */}
            <Tooltip title={isDark ? t("login.lightTheme") : t("login.darkTheme")}>
              <IconButton onClick={toggleTheme} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2 }}>
                {isDark ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>

        <Divider sx={{ my: 2.5 }} />

        <Box component="form" onSubmit={handleLogin} sx={{ display: "grid", gap: 2 }}>
          <TextField
            label={t("login.usernameLabel")}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onBlur={() => setTouched((tt) => ({ ...tt, u: true }))}
            autoComplete="username"
            fullWidth
            error={!!usernameErr}
            helperText={usernameErr || " "}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <PersonOutlineIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />

          <TextField
            label={t("login.passwordLabel")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((tt) => ({ ...tt, p: true }))}
            type={showPw ? "text" : "password"}
            autoComplete="current-password"
            fullWidth
            error={!!passwordErr}
            helperText={
              passwordErr ? (
                passwordErr
              ) : capsOn ? (
                <span style={{ fontWeight: 900 }}>{t("login.errors.capsLockOn")}</span>
              ) : (
                " "
              )
            }
            onKeyUp={(e) => {
              const on = e.getModifierState && e.getModifierState("CapsLock");
              setCapsOn(!!on);
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <LockOutlinedIcon fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton onClick={() => setShowPw((s) => !s)} edge="end" aria-label="toggle password">
                    {showPw ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 0.25 }}>
            <Typography variant="caption" color="text.secondary">
              {t("login.themeLabel")}: <b>{mode}</b>
            </Typography>

            <MuiLink
              component="button"
              type="button"
              onClick={() => nav("/forgot-password")}
              underline="hover"
              sx={{ fontSize: 12, fontWeight: 800 }}
            >
              {t("login.forgotPassword")}
            </MuiLink>
          </Stack>

          <Button
            type="submit"
            variant="contained"
            size="large"
            disableElevation
            disabled={!canSubmit}
            startIcon={!loading ? <LoginRoundedIcon /> : null}
            sx={{ borderRadius: 2.2, py: 1.25, fontWeight: 950, textTransform: "none" }}
          >
            {loading ? (
              <>
                <CircularProgress size={20} sx={{ mr: 1.5, color: "white" }} />
                {t("login.submitting")}
              </>
            ) : (
              t("login.submit")
            )}
          </Button>

          {err && <Alert severity="error">{err}</Alert>}
        </Box>

        <Paper
          variant="outlined"
          sx={{
            mt: 2.25,
            p: 2,
            borderRadius: 2.5,
            bgcolor: isDark ? "rgba(255,255,255,0.03)" : "rgba(15,23,42,0.03)",
          }}
        >
          <Stack direction="row" alignItems="flex-start" gap={1.25}>
            <InfoOutlinedIcon fontSize="small" />
            <Box>
              <Typography fontWeight={950} sx={{ fontSize: 13 }}>
                {t("login.testAccountsTitle")}
              </Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mt: 0.3 }}
                dangerouslySetInnerHTML={{ __html: t("login.testAccountsDesc") }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.6 }}>
                {t("login.support")}: <b>support@gss.local</b> • {t("login.workingHours")}: <b>09:00–18:00</b>
              </Typography>
            </Box>
          </Stack>
        </Paper>

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2, textAlign: "center" }}>
          © {new Date().getFullYear()} <b>GSS</b> — {t("nav.appSubtitle")}
        </Typography>
      </Paper>
    </Box>
  );
}