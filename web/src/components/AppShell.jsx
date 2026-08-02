// src/components/AppShell.jsx
//
// HAFTA 8 - Aşama 3b GÜNCELLEMELERİ:
//   - useTranslation hook'u — tüm metinler i18n key'leriyle
//   - Üst barda dil seçici menü (TR/EN, bayrak emoji ile)
//   - ROLE_CONFIG'ten label kaldırıldı, dil-bağımlı olduğu için t() ile çekiliyor
//
// ✅ HAFTA 8 - Bug #12 FIX:
//   - getDisplayName + getSecondaryLabel helper'ları eklendi
//   - Avatar ve profil menüsünde öğrenci için fullName öncelikli, "No: 220511001" formatı
//   - Öğrenci artık her yerde "Ahmet Yılmaz" görüyor, altta "No: 220511001"

import { useEffect, useMemo, useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

import {
  api,
  clearToken,
  getToken,
  decodeRoleFromJwt,
  decodeJwtPayload,
} from "../api/http";

import {
  AppBar,
  Toolbar,
  Typography,
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Chip,
  IconButton,
  Tooltip,
  CircularProgress,
  Stack,
  useMediaQuery,
  Button,
  Avatar,
  Menu,
  MenuItem,
  alpha,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";

import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import AdminPanelSettingsRoundedIcon from "@mui/icons-material/AdminPanelSettingsRounded";
import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";
import MenuBookRoundedIcon from "@mui/icons-material/MenuBookRounded";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import DarkModeRoundedIcon from "@mui/icons-material/DarkModeRounded";
import LightModeRoundedIcon from "@mui/icons-material/LightModeRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import FaceRoundedIcon from "@mui/icons-material/FaceRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";

const DRAWER_WIDTH = 280;

// Rol için sadece görsel meta (renkler, emoji). Label artık t() ile çekiliyor.
const ROLE_CONFIG = {
  ADMIN:   { color: "#10b981", bg: "rgba(16, 185, 129, 0.1)",  icon: "👨‍💼" },
  TEACHER: { color: "#3b82f6", bg: "rgba(59, 130, 246, 0.1)",  icon: "👨‍🏫" },
  STUDENT: { color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.1)",  icon: "👨‍🎓" },
  GUEST:   { color: "#6b7280", bg: "rgba(107, 114, 128, 0.1)", icon: "👤" },
};

// Dil seçenekleri — bayrak + label
const LANGUAGES = [
  { code: "tr", flag: "🇹🇷", label: "Türkçe" },
  { code: "en", flag: "🇬🇧", label: "English" },
];

// ════════════════════════════════════════════════════════════════
// ✅ HAFTA 8 — Bug #12 FIX: Display name helpers
// ════════════════════════════════════════════════════════════════

/**
 * Kullanıcıya gösterilecek ana ismi seçer.
 *  - fullName varsa onu kullan ("Ahmet Yılmaz")
 *  - yoksa username ("23012345" veya "ogr_ayse")
 *  - hiçbiri yoksa "—"
 *
 * STUDENT kayıtlarında username = öğrenci numarası olduğundan,
 * fullName'i öne çekmek UX için kritik — öğrenci kendi adını
 * görür, numarayı değil.
 */
function getDisplayName(me) {
  if (!me) return "—";
  if (me.fullName && String(me.fullName).trim()) return String(me.fullName).trim();
  if (me.username) return me.username;
  return "—";
}

/**
 * Avatar/isim altında gösterilecek ikincil etiket.
 *  - STUDENT için: "No: 220511001"  (öğrenci numarası)
 *  - Diğer roller için: "@username"
 *  - studentNumber/username yoksa boş string
 *
 * Bu sadece fullName varken anlamlı — fullName yoksa primary'de
 * zaten username görünüyor, secondary'yi gizleyelim (caller karar verir).
 */
function getSecondaryLabel(me) {
  if (!me) return "";
  if (me.role === "STUDENT" && me.studentNumber) {
    return `No: ${me.studentNumber}`;
  }
  if (me.username) return `@${me.username}`;
  return "";
}

function getInitials(name) {
  if (!name) return "?";
  const parts = String(name).split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

/**
 * URL path'inden i18n title key'ini döner.
 * t() ile component içinde çevrilir.
 */
function titleKeyFromPath(pathname) {
  const routes = {
    "/admin/face-enrollments": "pageTitles.adminFaceEnrollments",
    "/admin": "pageTitles.adminPanel",
    "/teacher/questions": "pageTitles.teacherQuestions",
    "/teacher/exams": "pageTitles.teacherExams",
    "/teacher/assessments": "pageTitles.teacherAssessments",
    "/student/profile": "pageTitles.myFace",
    "/student/exams": "pageTitles.myExams",
    "/profile": "pageTitles.profile",
    "/settings": "pageTitles.settings",
    "/dashboard": "pageTitles.dashboard",
  };
  for (const [path, key] of Object.entries(routes)) {
    if (pathname.startsWith(path)) return key;
  }
  return "pageTitles.default";
}

export default function AppShell({ mode, toggleTheme }) {
  const nav = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  // ✅ YENİ - i18n
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language?.split("-")[0] || "tr"; // "en-US" → "en"
  const currentLangMeta = LANGUAGES.find((l) => l.code === currentLang) || LANGUAGES[0];

  const [mobileOpen, setMobileOpen] = useState(false);
  const [me, setMe] = useState(null);
  const [loadingMe, setLoadingMe] = useState(true);
  const [profileMenuAnchor, setProfileMenuAnchor] = useState(null);

  // ✅ YENİ - Dil seçici menü anchor
  const [langMenuAnchor, setLangMenuAnchor] = useState(null);

  const role = me?.role || "GUEST";
  const roleConfig = ROLE_CONFIG[role] || ROLE_CONFIG.GUEST;
  const roleLabel = t(`roles.${role}`, t("roles.GUEST"));

  const isAdmin = role === "ADMIN";
  const isTeacher = role === "TEACHER";
  const isStudent = role === "STUDENT";

  // ✅ HAFTA 8 — Bug #12 FIX: tek noktadan hesapla, her yerde kullan
  const displayName = getDisplayName(me);
  const secondaryLabel = getSecondaryLabel(me);
  // fullName VAR ve secondary değer primary'den farklıysa secondary'yi göster
  const showSecondary = !!me?.fullName && !!secondaryLabel && secondaryLabel !== displayName;

  // ✅ Dile bağımlı — i18n.language deps'i kritik
  const pageTitle = useMemo(
    () => t(titleKeyFromPath(location.pathname)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location.pathname, i18n.language]
  );

  async function resolveMe() {
    try {
      const data = await api.get("/api/users/me");
      setMe(data);
      localStorage.setItem("me", JSON.stringify(data));
      return;
    } catch {
      const token = getToken();
      if (!token) throw new Error("NO_TOKEN");

      const cached = localStorage.getItem("me");
      if (cached) {
        try {
          setMe(JSON.parse(cached));
          return;
        } catch {}
      }

      const role2 = decodeRoleFromJwt(token);
      const payload = decodeJwtPayload(token);
      const username = payload?.sub || payload?.username || "user";
      const id = payload?.userId || payload?.id || null;

      const fallbackMe = { id, username, role: role2 || "GUEST" };
      setMe(fallbackMe);
      localStorage.setItem("me", JSON.stringify(fallbackMe));
    }
  }

  useEffect(() => {
    (async () => {
      try {
        setLoadingMe(true);
        await resolveMe();
      } catch {
        clearToken();
        localStorage.removeItem("me");
        nav("/login", { replace: true });
      } finally {
        setLoadingMe(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav]);

  function logout() {
    clearToken();
    localStorage.removeItem("me");
    nav("/login", { replace: true });
  }

  function handleProfileNav() {
    setProfileMenuAnchor(null);
    nav("/profile");
  }

  function handleSettingsNav() {
    setProfileMenuAnchor(null);
    nav("/settings");
  }

  // ✅ YENİ - Dil değiştir
  function changeLanguage(code) {
    i18n.changeLanguage(code);
    setLangMenuAnchor(null);
  }

  // ───────── Nav item'ları ─────────

  const navItems = useMemo(() => {
    const items = [];

    items.push({
      label: t("nav.dashboard"),
      path: "/dashboard",
      icon: <DashboardRoundedIcon />,
      section: "main",
    });

    if (isStudent) {
      items.push({
        label: t("nav.myExams"),
        path: "/student/exams",
        icon: <SchoolRoundedIcon />,
        section: "student",
      });
      items.push({
        label: t("nav.myFace"),
        path: "/student/profile",
        icon: <FaceRoundedIcon />,
        section: "student",
      });
    }

    if (isTeacher || isAdmin) {
      items.push(
        {
          label: t("nav.questionBank"),
          path: "/teacher/questions",
          icon: <MenuBookRoundedIcon />,
          section: "teacher",
        },
        {
          label: t("nav.examManagement"),
          path: "/teacher/exams",
          icon: <AssignmentRoundedIcon />,
          section: "teacher",
        },
        {
          label: t("nav.assessment"),
          path: "/teacher/assessments",
          icon: <FactCheckRoundedIcon />,
          section: "teacher",
        }
      );
    }

    if (isAdmin) {
      items.push({
        label: t("nav.adminPanel"),
        path: "/admin",
        icon: <AdminPanelSettingsRoundedIcon />,
        section: "admin",
      });
    }

    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, isTeacher, isStudent, i18n.language]);

  const groupedNavItems = useMemo(() => {
    const groups = { main: [], student: [], teacher: [], admin: [] };
    navItems.forEach((item) => groups[item.section].push(item));
    return groups;
  }, [navItems]);

  const isActive = (path) =>
    location.pathname === path || location.pathname.startsWith(path + "/");

  useEffect(() => {
    if (!loadingMe && me && !isAdmin && location.pathname.startsWith("/admin")) {
      nav("/dashboard", { replace: true });
    }
  }, [loadingMe, me, isAdmin, location.pathname, nav]);

  useEffect(() => {
    if (!isDesktop) setMobileOpen(false);
  }, [location.pathname, isDesktop]);

  // ───────── Drawer (sidebar) ─────────

  const drawerContent = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      {/* Logo & Branding */}
      <Box
        sx={{
          p: 3,
          background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.1)} 0%, ${alpha(
            theme.palette.primary.dark,
            0.05
          )} 100%)`,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1.5} mb={1}>
          <Box
            sx={{
              width: 40,
              height: 40,
              borderRadius: 2,
              background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "white",
              fontWeight: 700,
              fontSize: 20,
            }}
          >
            📚
          </Box>
          <Box>
            <Typography variant="h6" fontWeight={700} lineHeight={1.2}>
              {t("nav.appTitle")}
            </Typography>
            <Typography variant="caption" color="text.secondary" lineHeight={1}>
              {t("nav.appSubtitle")}
            </Typography>
          </Box>
        </Stack>

        {me && (
          <Stack direction="row" spacing={1} alignItems="center" mt={2}>
            <Chip
              label={roleLabel}
              size="small"
              icon={<span style={{ fontSize: 14 }}>{roleConfig.icon}</span>}
              sx={{
                bgcolor: roleConfig.bg,
                color: roleConfig.color,
                fontWeight: 600,
                border: `1px solid ${alpha(roleConfig.color, 0.3)}`,
              }}
            />
          </Stack>
        )}
      </Box>

      {/* Navigation */}
      <Box sx={{ flex: 1, overflow: "auto", py: 2 }}>
        {groupedNavItems.main.length > 0 && (
          <NavSection
            title={t("nav.sections.main")}
            items={groupedNavItems.main}
            isActive={isActive}
            nav={nav}
            theme={theme}
          />
        )}
        {groupedNavItems.student.length > 0 && (
          <NavSection
            title={t("nav.sections.student")}
            items={groupedNavItems.student}
            isActive={isActive}
            nav={nav}
            theme={theme}
          />
        )}
        {groupedNavItems.teacher.length > 0 && (
          <NavSection
            title={t("nav.sections.teacher")}
            items={groupedNavItems.teacher}
            isActive={isActive}
            nav={nav}
            theme={theme}
          />
        )}
        {groupedNavItems.admin.length > 0 && (
          <NavSection
            title={t("nav.sections.admin")}
            items={groupedNavItems.admin}
            isActive={isActive}
            nav={nav}
            theme={theme}
            successColor
          />
        )}
      </Box>

      <Divider />

      {/* Footer */}
      <Box sx={{ p: 2 }}>
        <Stack spacing={1}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={mode === "light" ? <DarkModeRoundedIcon /> : <LightModeRoundedIcon />}
            onClick={toggleTheme}
            sx={{
              textTransform: "none",
              fontWeight: 600,
              borderRadius: 2,
              justifyContent: "flex-start",
            }}
          >
            {mode === "light" ? t("nav.darkMode") : t("nav.lightMode")}
          </Button>

          <Button
            fullWidth
            variant="outlined"
            color="error"
            startIcon={<LogoutRoundedIcon />}
            onClick={logout}
            sx={{
              textTransform: "none",
              fontWeight: 600,
              borderRadius: 2,
              justifyContent: "flex-start",
            }}
          >
            {t("nav.logout")}
          </Button>
        </Stack>

        <Typography
          variant="caption"
          color="text.secondary"
          textAlign="center"
          display="block"
          mt={2}
          sx={{ opacity: 0.7 }}
        >
          v1.0.0 • {new Date().getFullYear()}
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          bgcolor: "background.paper",
          backdropFilter: "blur(20px)",
          borderBottom: 1,
          borderColor: "divider",
          zIndex: (z) => z.zIndex.drawer + 1,
        }}
      >
        <Toolbar sx={{ gap: 2, minHeight: { xs: 64, md: 70 } }}>
          {!isDesktop && (
            <IconButton
              onClick={() => setMobileOpen(true)}
              sx={{
                border: 1,
                borderColor: "divider",
                borderRadius: 2.5,
                bgcolor: alpha(theme.palette.primary.main, 0.04),
                "&:hover": {
                  bgcolor: alpha(theme.palette.primary.main, 0.08),
                  borderColor: "primary.main",
                },
              }}
            >
              <MenuRoundedIcon />
            </IconButton>
          )}

          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box
                sx={{
                  width: 36,
                  height: 36,
                  borderRadius: 2,
                  background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
                  display: { xs: "none", sm: "flex" },
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 18,
                }}
              >
                📚
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h6"
                  fontWeight={700}
                  noWrap
                  sx={{
                    color: "text.primary",
                    lineHeight: 1.2,
                    background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    backgroundClip: "text",
                  }}
                >
                  {pageTitle}
                </Typography>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    noWrap
                    sx={{ fontFamily: "monospace", fontSize: 11 }}
                  >
                    {location.pathname}
                  </Typography>
                  <Chip
                    label={roleConfig.icon + " " + roleLabel}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: 10,
                      fontWeight: 600,
                      bgcolor: alpha(roleConfig.color, 0.1),
                      color: roleConfig.color,
                      border: `1px solid ${alpha(roleConfig.color, 0.2)}`,
                      display: { xs: "none", md: "inline-flex" },
                    }}
                  />
                </Stack>
              </Box>
            </Stack>
          </Box>

          {loadingMe ? (
            <Stack
              direction="row"
              alignItems="center"
              spacing={1}
              sx={{
                px: 2,
                py: 1,
                borderRadius: 2,
                bgcolor: alpha(theme.palette.primary.main, 0.04),
              }}
            >
              <CircularProgress size={18} />
              <Typography variant="body2" color="text.secondary" fontWeight={500}>
                {t("nav.loadingUser")}
              </Typography>
            </Stack>
          ) : (
            <Stack direction="row" spacing={1} alignItems="center">
              {/* ✅ YENİ - Dil seçici */}
              <Tooltip title={t("nav.language")}>
                <IconButton
                  onClick={(e) => setLangMenuAnchor(e.currentTarget)}
                  sx={{
                    border: 1,
                    borderColor: "divider",
                    borderRadius: 2.5,
                    bgcolor: alpha(theme.palette.primary.main, 0.04),
                    "&:hover": {
                      bgcolor: alpha(theme.palette.primary.main, 0.08),
                      borderColor: "primary.main",
                    },
                    transition: "all 0.2s",
                    fontSize: 20,
                    lineHeight: 1,
                  }}
                >
                  <Box sx={{ fontSize: 20, lineHeight: 1 }}>{currentLangMeta.flag}</Box>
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
                    mt: 1.5,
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
                      <CheckRoundedIcon fontSize="small" sx={{ color: "primary.main" }} />
                    )}
                  </MenuItem>
                ))}
              </Menu>

              {/* Tema Toggle */}
              <Tooltip title={mode === "light" ? t("nav.darkMode") : t("nav.lightMode")}>
                <IconButton
                  onClick={toggleTheme}
                  sx={{
                    border: 1,
                    borderColor: "divider",
                    borderRadius: 2.5,
                    bgcolor: alpha(theme.palette.primary.main, 0.04),
                    "&:hover": {
                      bgcolor: alpha(theme.palette.primary.main, 0.08),
                      borderColor: "primary.main",
                      transform: "rotate(20deg)",
                    },
                    transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                  }}
                >
                  {mode === "light" ? (
                    <DarkModeRoundedIcon sx={{ color: "primary.main" }} />
                  ) : (
                    <LightModeRoundedIcon sx={{ color: "warning.main" }} />
                  )}
                </IconButton>
              </Tooltip>

              {/* Profil Button */}
              <Button
                onClick={(e) => setProfileMenuAnchor(e.currentTarget)}
                sx={{
                  textTransform: "none",
                  borderRadius: 2.5,
                  border: 1,
                  borderColor: "divider",
                  px: 1.5,
                  py: 0.75,
                  bgcolor: alpha(theme.palette.primary.main, 0.04),
                  transition: "all 0.2s",
                  "&:hover": {
                    bgcolor: alpha(theme.palette.primary.main, 0.08),
                    borderColor: "primary.main",
                    transform: "translateY(-2px)",
                    boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.15)}`,
                  },
                }}
              >
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Avatar
                    sx={{
                      width: 32,
                      height: 32,
                      bgcolor: roleConfig.color,
                      fontSize: 14,
                      fontWeight: 700,
                      border: `2px solid ${alpha(roleConfig.color, 0.2)}`,
                    }}
                  >
                    {/* ✅ Bug #12 FIX: getInitials artık displayName üzerinden */}
                    {getInitials(displayName)}
                  </Avatar>
                  {isDesktop && (
                    <Box sx={{ textAlign: "left" }}>
                      <Typography variant="body2" fontWeight={600} lineHeight={1.2} color="text.primary">
                        {/* ✅ Bug #12 FIX: tek noktadan displayName */}
                        {displayName}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        lineHeight={1}
                        sx={{ fontSize: 10 }}
                      >
                        {roleLabel}
                      </Typography>
                    </Box>
                  )}
                  <KeyboardArrowDownRoundedIcon fontSize="small" sx={{ color: "text.secondary" }} />
                </Stack>
              </Button>

              <Menu
                anchorEl={profileMenuAnchor}
                open={Boolean(profileMenuAnchor)}
                onClose={() => setProfileMenuAnchor(null)}
                transformOrigin={{ horizontal: "right", vertical: "top" }}
                anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
                PaperProps={{
                  sx: {
                    mt: 1.5,
                    minWidth: 260,
                    borderRadius: 3,
                    border: 1,
                    borderColor: "divider",
                    overflow: "visible",
                    boxShadow: `0 8px 24px ${alpha(theme.palette.common.black, 0.12)}`,
                    "&::before": {
                      content: '""',
                      display: "block",
                      position: "absolute",
                      top: 0,
                      right: 14,
                      width: 10,
                      height: 10,
                      bgcolor: "background.paper",
                      transform: "translateY(-50%) rotate(45deg)",
                      borderLeft: 1,
                      borderTop: 1,
                      borderColor: "divider",
                    },
                  },
                }}
              >
                {/* Header */}
                <Box
                  sx={{
                    px: 2.5,
                    py: 2,
                    background: `linear-gradient(135deg, ${alpha(roleConfig.color, 0.1)} 0%, ${alpha(
                      roleConfig.color,
                      0.05
                    )} 100%)`,
                    borderBottom: 1,
                    borderColor: "divider",
                  }}
                >
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Avatar
                      sx={{
                        width: 48,
                        height: 48,
                        bgcolor: roleConfig.color,
                        fontSize: 18,
                        fontWeight: 700,
                        border: `3px solid ${alpha(roleConfig.color, 0.2)}`,
                      }}
                    >
                      {/* ✅ Bug #12 FIX: getInitials displayName ile */}
                      {getInitials(displayName)}
                    </Avatar>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="subtitle1" fontWeight={700} noWrap>
                        {/* ✅ Bug #12 FIX: displayName */}
                        {displayName}
                      </Typography>
                      {/* ✅ Bug #12 FIX: STUDENT için "No: 220511001", diğerleri için "@username".
                          fullName boşsa primary'de zaten username görünüyor — gizle. */}
                      {showSecondary && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          noWrap
                          sx={{ fontFamily: "monospace", fontSize: 10, display: "block", mb: 0.4 }}
                        >
                          {secondaryLabel}
                        </Typography>
                      )}
                      <Chip
                        label={roleConfig.icon + " " + roleLabel}
                        size="small"
                        sx={{
                          height: 22,
                          fontSize: 11,
                          fontWeight: 600,
                          bgcolor: alpha(roleConfig.color, 0.15),
                          color: roleConfig.color,
                          border: `1px solid ${alpha(roleConfig.color, 0.3)}`,
                        }}
                      />
                    </Box>
                  </Stack>
                </Box>

                <Box sx={{ py: 1 }}>
                  <MenuItem
                    onClick={handleProfileNav}
                    sx={{
                      mx: 1,
                      borderRadius: 2,
                      py: 1.2,
                      "&:hover": { bgcolor: alpha(theme.palette.primary.main, 0.08) },
                    }}
                  >
                    <ListItemIcon>
                      <PersonRoundedIcon fontSize="small" sx={{ color: "primary.main" }} />
                    </ListItemIcon>
                    <ListItemText
                      primary={t("nav.profile")}
                      primaryTypographyProps={{ fontWeight: 500, fontSize: 14 }}
                    />
                  </MenuItem>

                  <MenuItem
                    onClick={handleSettingsNav}
                    sx={{
                      mx: 1,
                      borderRadius: 2,
                      py: 1.2,
                      "&:hover": { bgcolor: alpha(theme.palette.primary.main, 0.08) },
                    }}
                  >
                    <ListItemIcon>
                      <SettingsRoundedIcon fontSize="small" sx={{ color: "primary.main" }} />
                    </ListItemIcon>
                    <ListItemText
                      primary={t("nav.settings")}
                      primaryTypographyProps={{ fontWeight: 500, fontSize: 14 }}
                    />
                  </MenuItem>
                </Box>

                <Divider sx={{ my: 0.5 }} />

                <Box sx={{ p: 1 }}>
                  <MenuItem
                    onClick={() => {
                      setProfileMenuAnchor(null);
                      logout();
                    }}
                    sx={{
                      borderRadius: 2,
                      py: 1.2,
                      color: "error.main",
                      "&:hover": { bgcolor: alpha(theme.palette.error.main, 0.08) },
                    }}
                  >
                    <ListItemIcon>
                      <LogoutRoundedIcon fontSize="small" color="error" />
                    </ListItemIcon>
                    <ListItemText
                      primary={t("nav.logout")}
                      primaryTypographyProps={{ fontWeight: 600, fontSize: 14 }}
                    />
                  </MenuItem>
                </Box>
              </Menu>
            </Stack>
          )}
        </Toolbar>
      </AppBar>

      {isDesktop && (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            [`& .MuiDrawer-paper`]: {
              width: DRAWER_WIDTH,
              boxSizing: "border-box",
              borderRight: 1,
              borderColor: "divider",
            },
          }}
        >
          <Toolbar />
          {drawerContent}
        </Drawer>
      )}

      {!isDesktop && (
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            [`& .MuiDrawer-paper`]: {
              width: DRAWER_WIDTH,
              borderRight: 1,
              borderColor: "divider",
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      <Box
        component="main"
        sx={{
          flex: 1,
          pt: { xs: 9, md: 10 },
          px: { xs: 2, md: 4 },
          pb: 4,
          bgcolor: "background.default",
          minHeight: "100vh",
        }}
      >
        <Box sx={{ maxWidth: 1400, mx: "auto" }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}

// ════════════════════════════════════════════════════════════════
// Sidebar bölüm component'i — kod tekrarını azaltmak için ayrıldı
// ════════════════════════════════════════════════════════════════
function NavSection({ title, items, isActive, nav, theme, successColor = false }) {
  const accent = successColor ? theme.palette.success.main : theme.palette.primary.main;

  return (
    <Box sx={{ px: 2, mb: 1 }}>
      <Typography
        variant="caption"
        fontWeight={700}
        color="text.secondary"
        sx={{ px: 2, py: 1, display: "block", textTransform: "uppercase", letterSpacing: 1 }}
      >
        {title}
      </Typography>
      <List disablePadding>
        {items.map((item) => (
          <ListItemButton
            key={item.path}
            onClick={() => nav(item.path)}
            selected={isActive(item.path)}
            sx={{
              borderRadius: 2,
              mb: 0.5,
              py: 1.2,
              "&.Mui-selected": {
                bgcolor: alpha(accent, 0.12),
                borderLeft: `3px solid ${accent}`,
                "&:hover": { bgcolor: alpha(accent, 0.16) },
              },
              "&:hover": {
                bgcolor: alpha(theme.palette.action.hover, 0.04),
              },
            }}
          >
            <ListItemIcon
              sx={{
                minWidth: 40,
                color: isActive(item.path) ? (successColor ? "success.main" : "primary.main") : "text.secondary",
              }}
            >
              {item.icon}
            </ListItemIcon>
            <ListItemText
              primary={item.label}
              primaryTypographyProps={{
                fontWeight: isActive(item.path) ? 600 : 500,
                fontSize: 14,
              }}
            />
          </ListItemButton>
        ))}
      </List>
    </Box>
  );
}