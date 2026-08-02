// src/pages/ForgotPassword.jsx
//
// HAFTA 8 i18n geçişi:
//   - useTranslation hook ile tüm hardcoded TR metinler t() çekiyor
//   - Validation + error mesajları locale'dan
//   - description/successMessage HTML içerikleri dangerouslySetInnerHTML ile

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../api/http";

import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  InputAdornment,
  Divider,
  Stack,
  Link as MuiLink,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";

import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";

function extractErrorMessageImpl(e, fallback) {
  const msg =
    e?.response?.data?.message ||
    e?.data?.message ||
    e?.message ||
    e?.toString?.();
  if (typeof msg === "string" && msg.trim()) return msg;
  return fallback;
}

export default function ForgotPassword() {
  const nav = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { t } = useTranslation();

  const [identifier, setIdentifier] = useState("");
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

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

  const identifierErr = useMemo(() => {
    if (!touched) return "";
    if (!identifier.trim()) return t("forgotPassword.errors.identifierRequired");
    if (identifier.trim().length < 3) return t("forgotPassword.errors.identifierMin");
    return "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identifier, touched, t]);

  const canSubmit = !!identifier.trim() && !identifierErr && !loading;

  async function handleSubmit(e) {
    e.preventDefault();
    setErr("");
    setTouched(true);
    if (!identifier.trim()) return;

    setLoading(true);
    try {
      await api.post("/api/auth/forgot-password", { identifier: identifier.trim() });
      setDone(true);
    } catch (e2) {
      setErr(extractErrorMessageImpl(e2, t("forgotPassword.errors.submitFailed")));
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
          maxWidth: 520,
          borderRadius: 3.2,
          p: { xs: 3, sm: 4 },
          bgcolor: "background.paper",
          color: "text.primary",
          border: "1px solid",
          borderColor: "divider",
          boxShadow: isDark ? "0 18px 55px rgba(0,0,0,0.55)" : "0 12px 32px rgba(15,23,42,0.10)",
        }}
      >
        {/* HEADER */}
        <Stack direction="row" alignItems="center" gap={1.5}>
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
            }}
          >
            <LockResetRoundedIcon />
          </Box>
          <Box>
            <Typography variant="h6" fontWeight={950} sx={{ lineHeight: 1.1 }}>
              {t("forgotPassword.title")}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
              {t("forgotPassword.subtitle")}
            </Typography>
          </Box>
        </Stack>

        <Divider sx={{ my: 2.5 }} />

        {!done ? (
          <>
            {/* ===== FORM ===== */}
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mb: 2, lineHeight: 1.6 }}
              dangerouslySetInnerHTML={{ __html: t("forgotPassword.description") }}
            />

            <Box component="form" onSubmit={handleSubmit} sx={{ display: "grid", gap: 2 }}>
              <TextField
                label={t("forgotPassword.identifierLabel")}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                onBlur={() => setTouched(true)}
                autoComplete="username"
                fullWidth
                autoFocus
                error={!!identifierErr}
                helperText={identifierErr || " "}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <PersonOutlineIcon fontSize="small" />
                    </InputAdornment>
                  ),
                }}
              />

              <Button
                type="submit"
                variant="contained"
                size="large"
                disableElevation
                disabled={!canSubmit}
                startIcon={!loading ? <LockResetRoundedIcon /> : null}
                sx={{ borderRadius: 2.2, py: 1.25, fontWeight: 950, textTransform: "none" }}
              >
                {loading ? (
                  <>
                    <CircularProgress size={20} sx={{ mr: 1.5, color: "white" }} />
                    {t("forgotPassword.submitting")}
                  </>
                ) : (
                  t("forgotPassword.submit")
                )}
              </Button>

              {err && <Alert severity="error">{err}</Alert>}

              <Stack direction="row" justifyContent="center" sx={{ mt: 0.5 }}>
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => nav("/login")}
                  underline="hover"
                  sx={{ fontSize: 13, fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 0.5 }}
                >
                  <ArrowBackRoundedIcon sx={{ fontSize: 16 }} />
                  {t("forgotPassword.backToLogin")}
                </MuiLink>
              </Stack>
            </Box>

            {/* INFO BOX */}
            <Paper
              variant="outlined"
              sx={{
                mt: 2.5,
                p: 2,
                borderRadius: 2.5,
                bgcolor: isDark ? "rgba(255,255,255,0.03)" : "rgba(15,23,42,0.03)",
              }}
            >
              <Stack direction="row" alignItems="flex-start" gap={1.25}>
                <InfoOutlinedIcon fontSize="small" />
                <Box>
                  <Typography fontWeight={950} sx={{ fontSize: 13 }}>
                    {t("forgotPassword.securityNoteTitle")}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.3, lineHeight: 1.6 }}>
                    {t("forgotPassword.securityNoteText")}
                  </Typography>
                </Box>
              </Stack>
            </Paper>
          </>
        ) : (
          <>
            {/* ===== BAŞARI EKRANI ===== */}
            <Stack alignItems="center" gap={1.5} sx={{ py: 1 }}>
              <Box
                sx={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  display: "grid",
                  placeItems: "center",
                  bgcolor: isDark ? "rgba(26,127,90,0.2)" : "rgba(26,127,90,0.1)",
                  border: "1px solid",
                  borderColor: isDark ? "rgba(26,127,90,0.5)" : "rgba(26,127,90,0.3)",
                }}
              >
                <CheckCircleOutlineRoundedIcon sx={{ fontSize: 36, color: "#1A7F5A" }} />
              </Box>
              <Typography variant="h6" fontWeight={950} sx={{ textAlign: "center" }}>
                {t("forgotPassword.successTitle")}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ textAlign: "center", lineHeight: 1.7, maxWidth: 420 }}
                dangerouslySetInnerHTML={{ __html: t("forgotPassword.successMessage") }}
              />
            </Stack>

            <Divider sx={{ my: 3 }} />

            <Stack direction={{ xs: "column", sm: "row" }} gap={1.2} justifyContent="center">
              <Button
                variant="contained"
                onClick={() => nav("/login")}
                disableElevation
                sx={{ borderRadius: 2, fontWeight: 800, textTransform: "none", px: 3 }}
              >
                {t("forgotPassword.backToLogin")}
              </Button>
              <Button
                variant="outlined"
                onClick={() => {
                  setDone(false);
                  setIdentifier("");
                  setTouched(false);
                  setErr("");
                }}
                sx={{ borderRadius: 2, fontWeight: 800, textTransform: "none", px: 3 }}
              >
                {t("forgotPassword.newRequest")}
              </Button>
            </Stack>
          </>
        )}

        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 3, textAlign: "center" }}>
          © {new Date().getFullYear()} <b>GSS</b> — {t("nav.appSubtitle")}
        </Typography>
      </Paper>
    </Box>
  );
}