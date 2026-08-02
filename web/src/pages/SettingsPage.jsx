// src/pages/SettingsPage.jsx
//
// HAFTA 8 GÜNCELLEMELERİ:
//   - useTranslation hook'u — tüm metinler i18n key'leriyle
//   - Dil bölümü ARTIK GERÇEK ÇALIŞIR — chip'lere tıklayınca i18n.changeLanguage()
//   - Bildirimler bölümü kaldırıldı (kapsam dışı)
//   - 3 bölüm kaldı: Görünüm, Dil, Hesap

import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Box,
  Typography,
  Stack,
  Button,
  ToggleButton,
  ToggleButtonGroup,
  Chip,
  Divider,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";

import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import LanguageRoundedIcon from "@mui/icons-material/LanguageRounded";
import PaletteRoundedIcon from "@mui/icons-material/PaletteRounded";
import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";

const ACCENT = {
  navy: "#0B1F3A",
  amber: "#E8A020",
  success: "#1A7F5A",
  danger: "#C0392B",
};

// ════════════════════════════════════════════════════════════════
// Yardımcı component'ler
// ════════════════════════════════════════════════════════════════
function SectionHeader({ icon, title, subtitle, accent = ACCENT.navy }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  return (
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
          bgcolor: alpha(accent, isDark ? 0.2 : 0.12),
          display: "flex", alignItems: "center", justifyContent: "center",
          color: accent === ACCENT.navy && !isDark ? ACCENT.navy : accent,
        }}
      >
        {icon}
      </Box>
      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: "0.92rem" }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography sx={{ fontSize: "0.74rem", color: "text.disabled", mt: 0.1 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
    </Box>
  );
}

function Card({ children }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        borderRadius: "14px",
        border: `1.5px solid ${theme.palette.divider}`,
        overflow: "hidden",
        mb: 2.5,
        boxShadow: isDark
          ? `0 2px 12px ${alpha("#000", 0.3)}`
          : `0 2px 10px ${alpha(ACCENT.navy, 0.05)}`,
      }}
    >
      {children}
    </Box>
  );
}

// ════════════════════════════════════════════════════════════════
// ANA COMPONENT
// ════════════════════════════════════════════════════════════════
export default function SettingsPage({ mode, toggleTheme }) {
  const nav = useNavigate();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  // ✅ YENİ - i18n
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language?.split("-")[0] || "tr";

  function handleThemeChange(_, newMode) {
    if (newMode == null) return;
    if (newMode !== mode && typeof toggleTheme === "function") {
      toggleTheme();
    }
  }

  // ✅ YENİ - Gerçek dil değiştirme
  function changeLanguage(code) {
    if (code !== currentLang) {
      i18n.changeLanguage(code);
    }
  }

  function handleDeleteAccountClick() {
    alert(t("settings.account.deleteAccountAlert"));
  }

  // Mevcut tema label'ı
  const themeLabel = mode === "dark"
    ? t("settings.appearance.dark")
    : t("settings.appearance.light");

  // Mevcut dil label'ı
  const langLabel = currentLang === "en"
    ? t("settings.language.english")
    : t("settings.language.turkish");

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
            display: "flex",
            alignItems: "center",
            gap: 2.5,
          }}
        >
          <Box sx={{ position: "absolute", right: -60, top: -60, width: 240, height: 240, borderRadius: "50%", border: `1px solid ${alpha("#fff", 0.06)}`, pointerEvents: "none" }} />
          <Box sx={{ position: "absolute", right: -20, bottom: -80, width: 180, height: 180, borderRadius: "50%", bgcolor: alpha(ACCENT.amber, 0.07), pointerEvents: "none" }} />

          <Box
            sx={{
              width: 64, height: 64, borderRadius: "16px",
              bgcolor: alpha("#fff", 0.1),
              border: `1.5px solid ${alpha("#fff", 0.18)}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              flexShrink: 0,
              position: "relative",
            }}
          >
            <SettingsRoundedIcon sx={{ fontSize: 32 }} />
          </Box>

          <Box sx={{ position: "relative", minWidth: 0 }}>
            <Typography sx={{ color: alpha("#fff", 0.5), fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", mb: 0.5 }}>
              {t("settings.header")}
            </Typography>
            <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: { xs: "1.4rem", md: "1.7rem" }, lineHeight: 1.2 }}>
              {t("settings.title")}
            </Typography>
            <Typography sx={{ color: alpha("#fff", 0.55), fontSize: "0.85rem", mt: 0.4 }}>
              {t("settings.subtitle")}
            </Typography>
          </Box>
        </Box>
      </Box>

      {/* ═══ GÖRÜNÜM ═══ */}
      <Card>
        <SectionHeader
          icon={<PaletteRoundedIcon sx={{ fontSize: 18 }} />}
          title={t("settings.appearance.title")}
          subtitle={t("settings.appearance.subtitle")}
        />
        <Box sx={{ p: 2.5 }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            gap={2}
          >
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: "0.92rem" }}>
                {t("settings.appearance.themeMode")}
              </Typography>
              <Typography sx={{ fontSize: "0.78rem", color: "text.secondary", mt: 0.3 }}>
                {t("settings.appearance.current")}: <strong>{themeLabel}</strong>
              </Typography>
            </Box>

            <ToggleButtonGroup
              value={mode || "light"}
              exclusive
              onChange={handleThemeChange}
              sx={{
                "& .MuiToggleButton-root": {
                  textTransform: "none",
                  fontWeight: 700,
                  px: 2.5,
                  py: 1,
                  borderRadius: "8px !important",
                  border: `1.5px solid ${theme.palette.divider} !important`,
                  mx: 0.4,
                  "&.Mui-selected": {
                    bgcolor: alpha(ACCENT.navy, isDark ? 0.25 : 0.1),
                    borderColor: `${ACCENT.navy} !important`,
                    color: isDark ? "#fff" : ACCENT.navy,
                    "&:hover": {
                      bgcolor: alpha(ACCENT.navy, isDark ? 0.35 : 0.15),
                    },
                  },
                },
              }}
            >
              <ToggleButton value="light">
                <LightModeRoundedIcon sx={{ mr: 1, fontSize: 18 }} />
                {t("settings.appearance.light")}
              </ToggleButton>
              <ToggleButton value="dark">
                <DarkModeRoundedIcon sx={{ mr: 1, fontSize: 18 }} />
                {t("settings.appearance.dark")}
              </ToggleButton>
            </ToggleButtonGroup>
          </Stack>
        </Box>
      </Card>

      {/* ═══ DİL ═══ */}
      <Card>
        <SectionHeader
          icon={<LanguageRoundedIcon sx={{ fontSize: 18 }} />}
          title={t("settings.language.title")}
          subtitle={t("settings.language.subtitle")}
        />
        <Box sx={{ p: 2.5 }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            gap={2}
          >
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: "0.92rem" }}>
                {t("settings.language.interfaceLanguage")}
              </Typography>
              <Typography sx={{ fontSize: "0.78rem", color: "text.secondary", mt: 0.3 }}>
                {t("settings.language.current")}: <strong>{langLabel}</strong>
              </Typography>
            </Box>

            <Stack direction="row" gap={1} flexWrap="wrap">
              {/* ✅ Türkçe Chip — tıklanabilir, gerçek çalışır */}
              <Chip
                label="🇹🇷 Türkçe"
                icon={currentLang === "tr" ? <CheckRoundedIcon style={{ fontSize: 16 }} /> : undefined}
                onClick={() => changeLanguage("tr")}
                sx={{
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  px: 0.5,
                  bgcolor: currentLang === "tr"
                    ? alpha(ACCENT.success, isDark ? 0.25 : 0.12)
                    : alpha(theme.palette.text.primary, isDark ? 0.06 : 0.04),
                  border: `1.5px solid ${currentLang === "tr" ? alpha(ACCENT.success, 0.4) : theme.palette.divider}`,
                  color: currentLang === "tr" ? ACCENT.success : "text.primary",
                  transition: "all 0.18s",
                  "&:hover": {
                    bgcolor: currentLang === "tr"
                      ? alpha(ACCENT.success, isDark ? 0.3 : 0.18)
                      : alpha(theme.palette.text.primary, isDark ? 0.1 : 0.07),
                  },
                  "& .MuiChip-icon": {
                    color: currentLang === "tr" ? ACCENT.success : undefined,
                  },
                }}
              />

              {/* ✅ English Chip — tıklanabilir, gerçek çalışır */}
              <Chip
                label="🇬🇧 English"
                icon={currentLang === "en" ? <CheckRoundedIcon style={{ fontSize: 16 }} /> : undefined}
                onClick={() => changeLanguage("en")}
                sx={{
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  px: 0.5,
                  bgcolor: currentLang === "en"
                    ? alpha(ACCENT.success, isDark ? 0.25 : 0.12)
                    : alpha(theme.palette.text.primary, isDark ? 0.06 : 0.04),
                  border: `1.5px solid ${currentLang === "en" ? alpha(ACCENT.success, 0.4) : theme.palette.divider}`,
                  color: currentLang === "en" ? ACCENT.success : "text.primary",
                  transition: "all 0.18s",
                  "&:hover": {
                    bgcolor: currentLang === "en"
                      ? alpha(ACCENT.success, isDark ? 0.3 : 0.18)
                      : alpha(theme.palette.text.primary, isDark ? 0.1 : 0.07),
                  },
                  "& .MuiChip-icon": {
                    color: currentLang === "en" ? ACCENT.success : undefined,
                  },
                }}
              />
            </Stack>
          </Stack>
        </Box>
      </Card>

      {/* ═══ HESAP ═══ */}
      <Card>
        <SectionHeader
          icon={<PersonRoundedIcon sx={{ fontSize: 18 }} />}
          title={t("settings.account.title")}
          subtitle={t("settings.account.subtitle")}
        />
        <Box sx={{ p: 2.5 }}>
          <Stack spacing={1.5}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", sm: "center" }}
              gap={1.5}
            >
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: "0.92rem" }}>
                  {t("settings.account.changePassword")}
                </Typography>
                <Typography sx={{ fontSize: "0.78rem", color: "text.secondary", mt: 0.3 }}>
                  {t("settings.account.changePasswordDesc")}
                </Typography>
              </Box>
              <Button
                variant="outlined"
                startIcon={<LockResetRoundedIcon />}
                onClick={() => nav("/profile")}
                sx={{ textTransform: "none", borderRadius: 2, fontWeight: 700 }}
              >
                {t("settings.account.goToProfile")}
              </Button>
            </Stack>

            <Divider sx={{ my: 1 }} />

            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", sm: "center" }}
              gap={1.5}
            >
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: "0.92rem", color: ACCENT.danger }}>
                  {t("settings.account.deleteAccount")}
                </Typography>
                <Typography sx={{ fontSize: "0.78rem", color: "text.secondary", mt: 0.3 }}>
                  {t("settings.account.deleteAccountDesc")}
                </Typography>
              </Box>
              <Button
                variant="outlined"
                color="error"
                startIcon={<DeleteForeverRoundedIcon />}
                onClick={handleDeleteAccountClick}
                sx={{ textTransform: "none", borderRadius: 2, fontWeight: 700 }}
              >
                {t("settings.account.deleteAccountAction")}
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Card>
    </Box>
  );
}