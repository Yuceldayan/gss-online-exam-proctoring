// src/components/TeacherProctoringPanel.jsx
//
// Öğretmen sınav-risk drill-down paneli.
//
// FAZ 4 GÜNCELLEMELERİ (Mayıs 2026):
//   - Tüm hardcoded Türkçe metinler i18n'e taşındı (useTranslation + t())
//   - teacherProctoringPanel.* anahtarları tr.json + en.json'da tanımlı
//   - STATUS_META, SEVERITY_TIERS, EVENT_CATEGORIES sabitleri artık SADECE
//     kod tutar (key, color, icon, threshold) — label/description/typeLabels
//     kaldırıldı. Render anında t(`...${key}...`) ile çekiliyor.
//   - generateVerdictSentence, formatRelativeTime, formatAbsoluteTime
//     artık t/locale argümanı alır (saf fonksiyon kalır, dil değişimi anlık).
//   - Dinamik verdict cümleleri için {{count}} ve {{names}} interpolation.
//
// FAZ 2 GÜNCELLEMESİ:
//   - EVENT_CATEGORIES'te CUT_ATTEMPT + KEYBOARD_SHORTCUT_BLOCKED → "copy"
//   - FULLSCREEN_REENTER_FAILED → "navigation"
//   - PAGE_VISIBLE kaldırıldı (backend göndermiyor)

import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Box,
  CircularProgress,
  Stack,
  Typography,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  IconButton,
  InputAdornment,
  Tooltip,
  Drawer,
  Collapse,
} from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";

import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import SortRoundedIcon from "@mui/icons-material/SortRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import ReportProblemRoundedIcon from "@mui/icons-material/ReportProblemRounded";
import GppMaybeRoundedIcon from "@mui/icons-material/GppMaybeRounded";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import TimelineRoundedIcon from "@mui/icons-material/TimelineRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import OpenInFullRoundedIcon from "@mui/icons-material/OpenInFullRounded";
import FullscreenExitRoundedIcon from "@mui/icons-material/FullscreenExitRounded";
import MouseRoundedIcon from "@mui/icons-material/MouseRounded";
import VolumeUpRoundedIcon from "@mui/icons-material/VolumeUpRounded";
import DevicesOtherRoundedIcon from "@mui/icons-material/DevicesOtherRounded";

import {
  getProctoringRiskOverview,
  getProctoringEventsByExamAndStudent,
} from "../api/proctoring";

import { fmtDateTime } from "../utils/dateFormat";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS — sadece kod & görsel veri. Labels/descriptions i18n üzerinden.
// ─────────────────────────────────────────────────────────────────────────────
const STATUS_META = {
  NORMAL:          { color: "#1A7F5A", icon: CheckCircleRoundedIcon },
  SUSPICIOUS:      { color: "#EAB308", icon: WarningAmberRoundedIcon },
  HIGH_RISK:       { color: "#EA580C", icon: ReportProblemRoundedIcon },
  CHEATING_LIKELY: { color: "#C0392B", icon: GppMaybeRoundedIcon },
};

const STATUS_ORDER = ["CHEATING_LIKELY", "HIGH_RISK", "SUSPICIOUS", "NORMAL"];

const SEVERITY_TIERS = [
  { key: "critical", min: 40, color: "#C0392B" },
  { key: "high",     min: 20, color: "#EA580C" },
  { key: "medium",   min: 10, color: "#EAB308" },
  { key: "low",      min: 5,  color: "#1A7F5A" },
  { key: "info",     min: 0,  color: "#6B7280" },
];

function severityTier(severity) {
  const v = Number(severity || 0);
  return SEVERITY_TIERS.find((t) => v >= t.min) || SEVERITY_TIERS[SEVERITY_TIERS.length - 1];
}

// EVENT_CATEGORIES — backend ProctoringEventType.ALLOWED ile BİREBİR uyumlu.
// Yeni event tipi eklerken hem buraya hem eventTypes locale'ine ekle.
const EVENT_CATEGORIES = [
  {
    key: "termination",
    icon: GppMaybeRoundedIcon,
    color: "#C0392B",
    types: ["FULLSCREEN_VIOLATION_TERMINATED"],
  },
  {
    key: "visual",
    icon: VisibilityRoundedIcon,
    color: "#C0392B",
    types: ["IDENTITY_MISMATCH", "MULTI_FACE", "FACE_MISSING", "GAZE_DOWN_SUSPICIOUS", "GAZE_AWAY_SUSPICIOUS"],
  },
  {
    key: "objects",
    icon: DevicesOtherRoundedIcon,
    color: "#C0392B",
    types: ["PHONE_DETECTED", "TABLET_DETECTED", "HEADPHONES_DETECTED"],
  },
  {
    key: "navigation",
    icon: FullscreenExitRoundedIcon,
    color: "#EA580C",
    types: [
      "FULLSCREEN_EXIT",
      "FULLSCREEN_REENTER_FAILED",
      "WINDOW_BLUR",
      "PAGE_HIDDEN",
    ],
  },
  {
    key: "copy",
    icon: MouseRoundedIcon,
    color: "#EAB308",
    types: [
      "RIGHT_CLICK_ATTEMPT",
      "COPY_ATTEMPT",
      "PASTE_ATTEMPT",
      "CUT_ATTEMPT",
      "KEYBOARD_SHORTCUT_BLOCKED",
    ],
  },
  {
    key: "environment",
    icon: VolumeUpRoundedIcon,
    color: "#EAB308",
    types: ["AUDIO_SPIKE"],
  },
  {
    key: "info",
    icon: InfoOutlinedIcon,
    color: "#6B7280",
    types: ["WINDOW_FOCUS"],
  },
];

// Event tipini kategoriye yerleştir (info default)
function categorizeEvent(eventType) {
  for (const cat of EVENT_CATEGORIES) {
    if (cat.types.includes(eventType)) return cat.key;
  }
  return "info";
}

function groupEventsByCategory(events) {
  const groups = {};
  for (const cat of EVENT_CATEGORIES) {
    groups[cat.key] = { total: 0, byType: {}, latestTime: null, items: [] };
    for (const type of cat.types) {
      groups[cat.key].byType[type] = { count: 0, latestTime: null, items: [] };
    }
  }

  for (const event of events) {
    const catKey = categorizeEvent(event.eventType);
    if (!groups[catKey]) continue;

    groups[catKey].total += 1;
    groups[catKey].items.push(event);

    if (!groups[catKey].byType[event.eventType]) {
      groups[catKey].byType[event.eventType] = { count: 0, latestTime: null, items: [] };
    }
    groups[catKey].byType[event.eventType].count += 1;
    groups[catKey].byType[event.eventType].items.push(event);

    const ts = new Date(event.eventTime).getTime();
    if (!groups[catKey].latestTime || ts > groups[catKey].latestTime) {
      groups[catKey].latestTime = ts;
    }
    if (
      !groups[catKey].byType[event.eventType].latestTime ||
      ts > groups[catKey].byType[event.eventType].latestTime
    ) {
      groups[catKey].byType[event.eventType].latestTime = ts;
    }
  }

  return groups;
}

// ─────────────────────────────────────────────────────────────────────────────
// Verdict cümlesi — öğretmen dostu özet (i18n-aware)
// ─────────────────────────────────────────────────────────────────────────────
function generateVerdictSentence(studentRow, groups, totalEvents, t, locale) {
  if (totalEvents === 0) {
    return t("teacherProctoringPanel.verdict.noEvents");
  }

  const parts = [];
  const counts = {
    termination: groups.termination?.total || 0,
    visual:      groups.visual?.total      || 0,
    objects:     groups.objects?.total     || 0,
    navigation:  groups.navigation?.total  || 0,
    copy:        groups.copy?.total        || 0,
    environment: groups.environment?.total || 0,
  };

  if (counts.termination > 0)
    parts.push(t("teacherProctoringPanel.verdict.parts.termination", { count: counts.termination }));
  if (counts.visual > 0)
    parts.push(t("teacherProctoringPanel.verdict.parts.visual", { count: counts.visual }));
  if (counts.objects > 0) {
    // Hangi nesneler tespit edildiyse onları say (daha bilgilendirici)
    const objectNames = [];
    if ((groups.objects?.byType?.PHONE_DETECTED?.count || 0) > 0)
      objectNames.push(t("teacherProctoringPanel.verdict.objectNames.phone"));
    if ((groups.objects?.byType?.TABLET_DETECTED?.count || 0) > 0)
      objectNames.push(t("teacherProctoringPanel.verdict.objectNames.tablet"));
    if ((groups.objects?.byType?.HEADPHONES_DETECTED?.count || 0) > 0)
      objectNames.push(t("teacherProctoringPanel.verdict.objectNames.headphones"));

    if (objectNames.length > 0) {
      parts.push(t("teacherProctoringPanel.verdict.parts.objectsWithNames", {
        count: counts.objects,
        names: objectNames.join("/"),
      }));
    } else {
      parts.push(t("teacherProctoringPanel.verdict.parts.objectsWithoutNames", {
        count: counts.objects,
      }));
    }
  }
  if (counts.navigation > 0)
    parts.push(t("teacherProctoringPanel.verdict.parts.navigation", { count: counts.navigation }));
  if (counts.copy > 0)
    parts.push(t("teacherProctoringPanel.verdict.parts.copy", { count: counts.copy }));
  if (counts.environment > 0)
    parts.push(t("teacherProctoringPanel.verdict.parts.environment", { count: counts.environment }));

  // Suffix — status'a göre öneri
  let suffix = "";
  const status = studentRow?.status;
  if (status === "CHEATING_LIKELY")  suffix = t("teacherProctoringPanel.verdict.suffix.CHEATING_LIKELY");
  else if (status === "HIGH_RISK")   suffix = t("teacherProctoringPanel.verdict.suffix.HIGH_RISK");
  else if (status === "SUSPICIOUS")  suffix = t("teacherProctoringPanel.verdict.suffix.SUSPICIOUS");

  if (parts.length === 0) {
    return t("teacherProctoringPanel.verdict.noViolations", {
      count: totalEvents,
      suffix,
    });
  }

  // İlk harfi locale-aware büyük yap (TR: "i" → "İ", "ı" → "I")
  const sentence = parts.join(", ");
  const capitalized = sentence.charAt(0).toLocaleUpperCase(locale) + sentence.slice(1);
  return t("teacherProctoringPanel.verdict.studentTemplate", {
    actions: capitalized,
    suffix,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Tarih biçimleyiciler (i18n-aware)
// ─────────────────────────────────────────────────────────────────────────────
function formatRelativeTime(value, t, locale) {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);

  const diffMs = Date.now() - d.getTime();
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60)  return t("teacherProctoringPanel.relativeTime.seconds", { count: sec });
  const min = Math.floor(sec / 60);
  if (min < 60)  return t("teacherProctoringPanel.relativeTime.minutes", { count: min });
  const hour = Math.floor(min / 60);
  if (hour < 24) return t("teacherProctoringPanel.relativeTime.hours", { count: hour });
  const day = Math.floor(hour / 24);
  if (day < 7)   return t("teacherProctoringPanel.relativeTime.days", { count: day });
  return fmtDateTime(d, locale);
}

function formatAbsoluteTime(value, locale) {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  try {
    return d.toLocaleString(locale, {
      day: "2-digit", month: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
  } catch {
    return "—";
  }
}

function tryFormatMetadata(metadata) {
  if (!metadata) return null;
  try {
    const parsed = typeof metadata === "string" ? JSON.parse(metadata) : metadata;
    if (!parsed || (typeof parsed === "object" && Object.keys(parsed).length === 0)) return null;
    return JSON.stringify(parsed, null, 2);
  } catch {
    return typeof metadata === "string" ? metadata : null;
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// StatusSummaryCard — ana panel üstündeki 4 özet kartı
// ═════════════════════════════════════════════════════════════════════════════
function StatusSummaryCard({ statusKey, count, total, t }) {
  const meta = STATUS_META[statusKey];
  const Icon = meta.icon;
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const label = t(`teacherProctoringPanel.status.${statusKey}.label`);

  return (
    <Box
      sx={{
        flex: 1, minWidth: 150,
        p: 2, borderRadius: 3,
        border: `1.5px solid ${alpha(meta.color, 0.35)}`,
        bgcolor: alpha(meta.color, isDark ? 0.12 : 0.06),
        display: "flex", flexDirection: "column", gap: 1,
      }}
    >
      <Stack direction="row" alignItems="center" gap={1}>
        <Icon sx={{ color: meta.color, fontSize: 20 }} />
        <Typography sx={{ fontWeight: 800, fontSize: "0.72rem", color: meta.color, letterSpacing: "0.05em", textTransform: "uppercase" }}>
          {label}
        </Typography>
      </Stack>
      <Typography sx={{ fontWeight: 800, fontSize: "2rem", lineHeight: 1, color: meta.color }}>
        {count}
      </Typography>
      <Typography sx={{ fontSize: "0.72rem", color: "text.disabled", fontWeight: 600 }}>
        {t("teacherProctoringPanel.summaryCard.percentOfTotal", { pct })}
      </Typography>
    </Box>
  );
}

function StatusBadge({ statusKey, t }) {
  const meta = STATUS_META[statusKey] || STATUS_META.NORMAL;
  const Icon = meta.icon;
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const label = t(`teacherProctoringPanel.status.${statusKey || "NORMAL"}.label`);

  return (
    <Box
      sx={{
        display: "inline-flex", alignItems: "center", gap: 0.6,
        px: 1.2, py: 0.4, borderRadius: "999px",
        bgcolor: alpha(meta.color, isDark ? 0.2 : 0.1),
        border: `1.5px solid ${alpha(meta.color, 0.45)}`,
      }}
    >
      <Icon sx={{ fontSize: 13, color: meta.color }} />
      <Typography sx={{ fontSize: "0.7rem", fontWeight: 800, color: meta.color, letterSpacing: "0.04em", textTransform: "uppercase", whiteSpace: "nowrap" }}>
        {label}
      </Typography>
    </Box>
  );
}

function RiskBar({ value, statusKey }) {
  const meta = STATUS_META[statusKey] || STATUS_META.NORMAL;
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const pct = Math.min(100, Math.round((Math.max(0, value) / 200) * 100));

  return (
    <Box sx={{ minWidth: 110 }}>
      <Stack direction="row" alignItems="baseline" gap={0.6}>
        <Typography sx={{ fontWeight: 800, fontSize: "1.05rem", color: meta.color }}>
          {value}
        </Typography>
        <Typography sx={{ fontSize: "0.68rem", color: "text.disabled" }}>/ 200</Typography>
      </Stack>
      <Box sx={{ mt: 0.5, height: 6, borderRadius: 999, bgcolor: alpha(theme.palette.text.primary, isDark ? 0.1 : 0.06), overflow: "hidden" }}>
        <Box sx={{ width: `${pct}%`, height: "100%", bgcolor: meta.color, transition: "width 400ms ease" }} />
      </Box>
    </Box>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// EventCategoryCard — kategori kartı (tıkla-genişlet alt tipler)
// ═════════════════════════════════════════════════════════════════════════════
function EventCategoryCard({ category, group, t, locale }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const [expanded, setExpanded] = useState(false);

  const Icon = category.icon;
  const total = group.total;
  const isEmpty = total === 0;

  const label = t(`teacherProctoringPanel.eventCategories.${category.key}.label`);
  const description = t(`teacherProctoringPanel.eventCategories.${category.key}.description`);

  const subtypes = category.types
    .map((type) => ({
      type,
      label: t(`teacherProctoringPanel.eventTypes.${type}`, { defaultValue: type }),
      count: group.byType[type]?.count || 0,
      latestTime: group.byType[type]?.latestTime || null,
    }))
    .filter((s) => s.count > 0);

  return (
    <Box
      sx={{
        borderRadius: 2,
        border: `1.5px solid ${isEmpty ? theme.palette.divider : alpha(category.color, 0.35)}`,
        bgcolor: isEmpty
          ? alpha(theme.palette.text.primary, isDark ? 0.025 : 0.015)
          : alpha(category.color, isDark ? 0.08 : 0.04),
        opacity: isEmpty ? 0.55 : 1,
        overflow: "hidden",
        transition: "all 200ms ease",
      }}
    >
      <Box
        onClick={() => !isEmpty && setExpanded((v) => !v)}
        sx={{
          px: 2, py: 1.5,
          display: "flex", alignItems: "center", gap: 1.5,
          cursor: isEmpty ? "default" : "pointer",
          "&:hover": isEmpty ? {} : { bgcolor: alpha(category.color, isDark ? 0.05 : 0.03) },
        }}
      >
        <Box
          sx={{
            width: 36, height: 36, borderRadius: "10px",
            bgcolor: alpha(category.color, isDark ? 0.18 : 0.12),
            border: `1.5px solid ${alpha(category.color, 0.35)}`,
            display: "flex", alignItems: "center", justifyContent: "center",
            color: category.color,
            flexShrink: 0,
          }}
        >
          <Icon sx={{ fontSize: 20 }} />
        </Box>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" alignItems="center" gap={1}>
            <Typography sx={{ fontWeight: 800, fontSize: "0.92rem", color: isEmpty ? "text.secondary" : "text.primary" }}>
              {label}
            </Typography>
            <Box
              sx={{
                px: 1, py: 0.1, borderRadius: "999px",
                bgcolor: alpha(category.color, isDark ? 0.25 : 0.15),
                border: `1px solid ${alpha(category.color, 0.4)}`,
              }}
            >
              <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: category.color }}>
                {t("teacherProctoringPanel.categoryCard.countTimes", { count: total })}
              </Typography>
            </Box>
          </Stack>
          <Typography sx={{ fontSize: "0.74rem", color: "text.disabled", mt: 0.3 }}>
            {isEmpty ? t("teacherProctoringPanel.categoryCard.noDetection") : description}
            {!isEmpty && group.latestTime && (
              <Box component="span" sx={{ ml: 1 }}>
                {t("teacherProctoringPanel.categoryCard.latest", {
                  time: formatRelativeTime(new Date(group.latestTime), t, locale),
                })}
              </Box>
            )}
          </Typography>
        </Box>

        {!isEmpty && (
          <Box
            sx={{
              transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 200ms ease",
              color: "text.disabled",
              flexShrink: 0,
            }}
          >
            <ExpandMoreRoundedIcon />
          </Box>
        )}
      </Box>

      <Collapse in={expanded && !isEmpty} timeout="auto" unmountOnExit>
        <Box
          sx={{
            px: 2, py: 1.5,
            borderTop: `1px dashed ${alpha(category.color, 0.3)}`,
            bgcolor: alpha(theme.palette.background.paper, isDark ? 0.5 : 0.6),
          }}
        >
          <Stack spacing={1}>
            {subtypes.map((s) => (
              <Stack key={s.type} direction="row" justifyContent="space-between" alignItems="center" sx={{ py: 0.5 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: "0.82rem", color: "text.primary" }}>
                    {s.label}
                  </Typography>
                  {s.latestTime && (
                    <Typography sx={{ fontSize: "0.7rem", color: "text.disabled", mt: 0.2 }}>
                      {t("teacherProctoringPanel.subtypeRow.latest", {
                        time: formatAbsoluteTime(new Date(s.latestTime), locale),
                      })}
                    </Typography>
                  )}
                </Box>
                <Box
                  sx={{
                    px: 1.2, py: 0.3, borderRadius: 1.5,
                    bgcolor: alpha(category.color, isDark ? 0.2 : 0.12),
                    minWidth: 50, textAlign: "center",
                  }}
                >
                  <Typography sx={{ fontSize: "0.85rem", fontWeight: 800, color: category.color }}>
                    {s.count}
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
        </Box>
      </Collapse>
    </Box>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// StudentDetailDrawer — sağdan açılan detay paneli
// ═════════════════════════════════════════════════════════════════════════════
function StudentDetailDrawer({ examId, studentRow, onClose, t, locale }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showRawTimeline, setShowRawTimeline] = useState(false);

  const open = Boolean(studentRow);

  useEffect(() => {
    let cancelled = false;
    if (!open || !studentRow || !examId) {
      setEvents([]);
      setError("");
      setShowRawTimeline(false);
      return undefined;
    }

    (async () => {
      try {
        setLoading(true);
        setError("");
        const data = await getProctoringEventsByExamAndStudent(examId, studentRow.studentId);
        if (cancelled) return;
        setEvents(Array.isArray(data) ? data : []);
      } catch (err) {
        if (cancelled) return;
        setError(
          err?.data?.message ||
            err?.message ||
            t("teacherProctoringPanel.drawer.loadError")
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, examId, studentRow]);

  // Severity dağılımı
  const severityDist = useMemo(() => {
    const dist = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    events.forEach((e) => {
      const tier = severityTier(e.severity);
      dist[tier.key] = (dist[tier.key] || 0) + 1;
    });
    return dist;
  }, [events]);

  const groups = useMemo(() => groupEventsByCategory(events), [events]);

  const verdict = useMemo(
    () =>
      studentRow
        ? generateVerdictSentence(studentRow, groups, events.length, t, locale)
        : "",
    [studentRow, groups, events.length, t, locale]
  );

  const meta = studentRow ? STATUS_META[studentRow.status] || STATUS_META.NORMAL : null;
  const StatusIcon = meta?.icon;
  const statusLabel = studentRow
    ? t(`teacherProctoringPanel.status.${studentRow.status || "NORMAL"}.label`)
    : "";

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", md: 600 },
          maxWidth: "100vw",
          bgcolor: "background.default",
        },
      }}
    >
      {!studentRow ? null : (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
          {/* ─── Drawer Header ─── */}
          <Box
            sx={{
              px: 2.5, py: 2,
              borderBottom: `1px solid ${theme.palette.divider}`,
              bgcolor: "background.paper",
            }}
          >
            <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1.5}>
              <Stack direction="row" gap={1.5} alignItems="center">
                <Box
                  sx={{
                    width: 42, height: 42, borderRadius: "12px",
                    bgcolor: alpha(meta.color, isDark ? 0.2 : 0.12),
                    border: `1.5px solid ${alpha(meta.color, 0.4)}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: meta.color,
                  }}
                >
                  <PersonRoundedIcon />
                </Box>
                <Box>
                  <Typography sx={{ fontSize: "0.65rem", fontWeight: 800, color: "text.disabled", letterSpacing: "0.1em", textTransform: "uppercase" }}>
                    {t("teacherProctoringPanel.drawer.studentDetailLabel")}
                  </Typography>
                  <Typography sx={{ fontWeight: 800, fontSize: "1.05rem", lineHeight: 1.2 }}>
                    {studentRow.username}
                  </Typography>
                  <Typography sx={{ fontSize: "0.72rem", color: "text.disabled", mt: 0.2 }}>
                    {t("teacherProctoringPanel.table.studentIdLabel")} {studentRow.studentId}
                  </Typography>
                </Box>
              </Stack>

              <IconButton
                onClick={onClose}
                size="small"
                sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 2 }}
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Stack>
          </Box>

          {/* ─── Content (scrollable) ─── */}
          <Box sx={{ flex: 1, overflowY: "auto", px: 2.5, py: 2.5 }}>
            {loading && (
              <Stack direction="row" alignItems="center" gap={1.5} sx={{ py: 4, justifyContent: "center" }}>
                <CircularProgress size={20} />
                <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
                  {t("teacherProctoringPanel.drawer.loading")}
                </Typography>
              </Stack>
            )}

            {error && (
              <Alert severity="error" sx={{ borderRadius: 2, mb: 2 }} onClose={() => setError("")}>
                {error}
              </Alert>
            )}

            {!loading && !error && (
              <>
                {/* 1) VERDICT KARTI */}
                <Box
                  sx={{
                    p: 2.2, borderRadius: 2,
                    bgcolor: alpha(meta.color, isDark ? 0.1 : 0.05),
                    border: `1.5px solid ${alpha(meta.color, 0.35)}`,
                    mb: 2.5,
                  }}
                >
                  <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 1 }}>
                    <StatusIcon sx={{ color: meta.color, fontSize: 20 }} />
                    <Typography sx={{ fontWeight: 800, fontSize: "0.95rem", color: meta.color, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      {statusLabel}
                    </Typography>
                  </Stack>

                  {/* Risk skoru + bar */}
                  <Stack direction="row" alignItems="baseline" gap={0.6} sx={{ mb: 1 }}>
                    <Typography sx={{ fontWeight: 800, fontSize: "1.6rem", color: meta.color, lineHeight: 1 }}>
                      {studentRow.riskScore}
                    </Typography>
                    <Typography sx={{ fontSize: "0.85rem", color: "text.disabled" }}>
                      {t("teacherProctoringPanel.drawer.riskScoreOutOf")}
                    </Typography>
                  </Stack>
                  <Box sx={{ height: 8, borderRadius: 999, bgcolor: alpha(theme.palette.text.primary, isDark ? 0.1 : 0.06), overflow: "hidden", mb: 1.5 }}>
                    <Box
                      sx={{
                        width: `${Math.min(100, Math.round((Math.max(0, studentRow.riskScore) / 200) * 100))}%`,
                        height: "100%",
                        bgcolor: meta.color,
                        transition: "width 600ms ease",
                      }}
                    />
                  </Box>

                  {/* Verdict cümlesi */}
                  <Typography sx={{ fontSize: "0.88rem", color: "text.primary", lineHeight: 1.55 }}>
                    {verdict}
                  </Typography>

                  {/* Hızlı stat'lar */}
                  <Stack direction="row" gap={2} flexWrap="wrap" sx={{ mt: 1.8, pt: 1.5, borderTop: `1px dashed ${alpha(meta.color, 0.25)}` }}>
                    <Box>
                      <Typography sx={{ fontSize: "0.65rem", color: "text.disabled", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                        {t("teacherProctoringPanel.drawer.totalEventCount")}
                      </Typography>
                      <Typography sx={{ fontWeight: 800, fontSize: "1.1rem", mt: 0.2 }}>
                        {studentRow.eventCount}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography sx={{ fontSize: "0.65rem", color: "text.disabled", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                        {t("teacherProctoringPanel.drawer.sessionCount")}
                      </Typography>
                      <Typography sx={{ fontWeight: 800, fontSize: "1.1rem", mt: 0.2 }}>
                        {studentRow.sessionCount}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography sx={{ fontSize: "0.65rem", color: "text.disabled", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                        {t("teacherProctoringPanel.drawer.lastActivity")}
                      </Typography>
                      <Typography sx={{ fontWeight: 700, fontSize: "0.85rem", mt: 0.3 }}>
                        {formatRelativeTime(studentRow.lastEventAt, t, locale)}
                      </Typography>
                    </Box>
                  </Stack>
                </Box>

                {/* 2) OLAY KATEGORİLERİ */}
                <Typography sx={{ fontWeight: 800, fontSize: "0.78rem", color: "text.disabled", letterSpacing: "0.08em", textTransform: "uppercase", mb: 1.2 }}>
                  {t("teacherProctoringPanel.drawer.eventCategoriesTitle")}
                </Typography>
                <Stack spacing={1.2} sx={{ mb: 2.5 }}>
                  {EVENT_CATEGORIES.map((cat) => (
                    <EventCategoryCard
                      key={cat.key}
                      category={cat}
                      group={groups[cat.key]}
                      t={t}
                      locale={locale}
                    />
                  ))}
                </Stack>

                {/* 3) SEVERITY DAĞILIMI */}
                <Typography sx={{ fontWeight: 800, fontSize: "0.78rem", color: "text.disabled", letterSpacing: "0.08em", textTransform: "uppercase", mb: 1.2 }}>
                  {t("teacherProctoringPanel.drawer.severityDistTitle")}
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2.5 }}>
                  {SEVERITY_TIERS.map((tier) => {
                    const count = severityDist[tier.key] || 0;
                    const muted = count === 0;
                    return (
                      <Box
                        key={tier.key}
                        sx={{
                          flex: "1 1 100px", minWidth: 90,
                          p: 1.2, borderRadius: 2,
                          bgcolor: muted ? "background.paper" : alpha(tier.color, isDark ? 0.16 : 0.08),
                          border: `1.5px solid ${muted ? theme.palette.divider : alpha(tier.color, 0.4)}`,
                          textAlign: "center",
                          opacity: muted ? 0.5 : 1,
                        }}
                      >
                        <Box
                          sx={{
                            width: 8, height: 8, borderRadius: "50%",
                            bgcolor: tier.color, mx: "auto", mb: 0.6,
                          }}
                        />
                        <Typography sx={{ fontWeight: 800, fontSize: "1.2rem", color: tier.color, lineHeight: 1 }}>
                          {count}
                        </Typography>
                        <Typography sx={{ fontSize: "0.65rem", color: "text.disabled", fontWeight: 700, mt: 0.4 }}>
                          {t(`teacherProctoringPanel.severity.${tier.key}`)}
                        </Typography>
                      </Box>
                    );
                  })}
                </Stack>

                {/* 4) HAM ZAMAN ÇİZELGESİ — varsayılan kapalı */}
                {events.length > 0 && (
                  <Box
                    sx={{
                      borderRadius: 2,
                      border: `1.5px solid ${theme.palette.divider}`,
                      overflow: "hidden",
                    }}
                  >
                    <Box
                      onClick={() => setShowRawTimeline((v) => !v)}
                      sx={{
                        px: 2, py: 1.5,
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        cursor: "pointer",
                        bgcolor: alpha(theme.palette.text.primary, isDark ? 0.04 : 0.02),
                        "&:hover": { bgcolor: alpha(theme.palette.text.primary, isDark ? 0.07 : 0.04) },
                      }}
                    >
                      <Stack direction="row" alignItems="center" gap={1}>
                        <TimelineRoundedIcon sx={{ fontSize: 18, color: "text.secondary" }} />
                        <Typography sx={{ fontWeight: 800, fontSize: "0.85rem" }}>
                          {t("teacherProctoringPanel.drawer.rawTimelineTitle")}
                        </Typography>
                        <Box
                          sx={{
                            px: 1, py: 0.1, borderRadius: "999px",
                            bgcolor: alpha(theme.palette.text.primary, isDark ? 0.12 : 0.08),
                          }}
                        >
                          <Typography sx={{ fontSize: "0.68rem", fontWeight: 700 }}>
                            {t("teacherProctoringPanel.drawer.eventCount", { count: events.length })}
                          </Typography>
                        </Box>
                      </Stack>
                      <Box
                        sx={{
                          transform: showRawTimeline ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 200ms ease",
                          color: "text.disabled",
                        }}
                      >
                        <ExpandMoreRoundedIcon />
                      </Box>
                    </Box>

                    <Collapse in={showRawTimeline} timeout="auto" unmountOnExit>
                      <Box sx={{ p: 2, bgcolor: "background.paper" }}>
                        <Box sx={{ position: "relative", pl: 2.5 }}>
                          <Box
                            sx={{
                              position: "absolute",
                              left: 7, top: 8, bottom: 8,
                              width: 2,
                              bgcolor: alpha(theme.palette.text.primary, isDark ? 0.12 : 0.08),
                            }}
                          />

                          <Stack spacing={1.2}>
                            {events.map((event) => {
                              const tier = severityTier(event.severity);
                              const metadataText = tryFormatMetadata(event.metadata);
                              return (
                                <Box key={event.id} sx={{ position: "relative" }}>
                                  <Box
                                    sx={{
                                      position: "absolute",
                                      left: -22, top: 14,
                                      width: 14, height: 14,
                                      borderRadius: "50%",
                                      bgcolor: tier.color,
                                      border: `3px solid ${theme.palette.background.paper}`,
                                      boxShadow: `0 0 0 2px ${alpha(tier.color, 0.5)}`,
                                    }}
                                  />
                                  <Box
                                    sx={{
                                      p: 1.5, borderRadius: 2,
                                      bgcolor: alpha(theme.palette.text.primary, isDark ? 0.04 : 0.02),
                                      border: `1px solid ${theme.palette.divider}`,
                                      borderLeft: `4px solid ${tier.color}`,
                                    }}
                                  >
                                    <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} sx={{ mb: 0.6 }}>
                                      <Typography sx={{ fontWeight: 800, fontSize: "0.82rem", fontFamily: "monospace" }}>
                                        {event.eventType}
                                      </Typography>
                                      <Box
                                        sx={{
                                          px: 0.9, py: 0.2,
                                          borderRadius: "6px",
                                          bgcolor: alpha(tier.color, isDark ? 0.2 : 0.12),
                                          border: `1px solid ${alpha(tier.color, 0.4)}`,
                                        }}
                                      >
                                        <Typography sx={{ fontSize: "0.62rem", fontWeight: 800, color: tier.color, letterSpacing: "0.03em" }}>
                                          {t("teacherProctoringPanel.drawer.severityLabel", { value: event.severity })}
                                        </Typography>
                                      </Box>
                                    </Stack>

                                    <Stack direction="row" alignItems="center" gap={0.6} sx={{ mb: metadataText ? 0.8 : 0 }}>
                                      <AccessTimeRoundedIcon sx={{ fontSize: 12, color: "text.disabled" }} />
                                      <Typography sx={{ fontSize: "0.7rem", color: "text.secondary" }}>
                                        {formatAbsoluteTime(event.eventTime, locale)} ·{" "}
                                        {formatRelativeTime(event.eventTime, t, locale)}
                                      </Typography>
                                    </Stack>

                                    {metadataText && (
                                      <Box
                                        component="pre"
                                        sx={{
                                          m: 0, mt: 0.5,
                                          p: 1, borderRadius: 1.5,
                                          overflowX: "auto",
                                          bgcolor: alpha(theme.palette.common.black, isDark ? 0.3 : 0.04),
                                          fontSize: "0.68rem",
                                          fontFamily: "'DM Mono', 'Roboto Mono', monospace",
                                          whiteSpace: "pre-wrap",
                                          wordBreak: "break-word",
                                          color: "text.secondary",
                                        }}
                                      >
                                        {metadataText}
                                      </Box>
                                    )}
                                  </Box>
                                </Box>
                              );
                            })}
                          </Stack>
                        </Box>
                      </Box>
                    </Collapse>
                  </Box>
                )}

                {events.length === 0 && (
                  <Box sx={{ p: 4, textAlign: "center", bgcolor: "background.paper", borderRadius: 2, border: `1px dashed ${theme.palette.divider}` }}>
                    <Typography sx={{ color: "text.disabled", fontWeight: 600 }}>
                      {t("teacherProctoringPanel.drawer.noEvents")}
                    </Typography>
                  </Box>
                )}
              </>
            )}
          </Box>
        </Box>
      )}
    </Drawer>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// ANA PANEL
// ═════════════════════════════════════════════════════════════════════════════
export default function TeacherProctoringPanel({ examId }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const { t, i18n } = useTranslation();
  const locale = i18n.language || "tr";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filtreler
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState("RISK_DESC");

  // Drawer state
  const [drawerStudent, setDrawerStudent] = useState(null);

  async function load() {
    if (!examId) return;
    try {
      setLoading(true);
      setError("");
      const res = await getProctoringRiskOverview(examId);
      setData(res || { examId, examTitle: "", totalStudents: 0, items: [] });
    } catch (err) {
      setError(
        err?.data?.message ||
          err?.message ||
          t("teacherProctoringPanel.loadError")
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId]);

  const statusCounts = useMemo(() => {
    const counts = { NORMAL: 0, SUSPICIOUS: 0, HIGH_RISK: 0, CHEATING_LIKELY: 0 };
    (data?.items || []).forEach((row) => {
      if (counts[row.status] != null) counts[row.status] += 1;
    });
    return counts;
  }, [data]);

  const filteredItems = useMemo(() => {
    let list = data?.items || [];

    if (statusFilter !== "ALL") {
      list = list.filter((r) => r.status === statusFilter);
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((r) => (r.username || "").toLowerCase().includes(q));
    }

    const sorted = [...list];
    switch (sortMode) {
      case "RISK_ASC":     sorted.sort((a, b) => a.riskScore - b.riskScore); break;
      case "USERNAME":     sorted.sort((a, b) => (a.username || "").localeCompare(b.username || "", locale)); break;
      case "EVENT_COUNT":  sorted.sort((a, b) => b.eventCount - a.eventCount); break;
      case "RISK_DESC":
      default:             sorted.sort((a, b) => b.riskScore - a.riskScore);
    }
    return sorted;
  }, [data, statusFilter, search, sortMode, locale]);

  // Tablo başlıkları — i18n.language değişince güncellenir
  const tableHeaders = useMemo(
    () => [
      t("teacherProctoringPanel.table.headers.student"),
      t("teacherProctoringPanel.table.headers.riskScore"),
      t("teacherProctoringPanel.table.headers.status"),
      t("teacherProctoringPanel.table.headers.events"),
      t("teacherProctoringPanel.table.headers.sessions"),
      t("teacherProctoringPanel.table.headers.lastActivity"),
      t("teacherProctoringPanel.table.headers.action"),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language]
  );

  if (loading) {
    return (
      <Box
        sx={{
          bgcolor: "background.paper",
          borderRadius: 3,
          border: `1px solid ${theme.palette.divider}`,
          p: 6,
          display: "flex", justifyContent: "center",
        }}
      >
        <Stack alignItems="center" gap={1.5}>
          <CircularProgress />
          <Typography color="text.secondary" sx={{ fontWeight: 600 }}>
            {t("teacherProctoringPanel.loading")}
          </Typography>
        </Stack>
      </Box>
    );
  }

  return (
    <Box>
      {/* HEADER */}
      <Box
        sx={{
          borderRadius: "14px", overflow: "hidden", mb: 2.5,
          bgcolor: "background.paper",
          border: `1.5px solid ${theme.palette.divider}`,
        }}
      >
        <Box
          sx={{
            px: 3, py: 2.2,
            bgcolor: isDark ? alpha("#0B1F3A", 0.95) : "#0B1F3A",
            display: "flex", alignItems: "center", justifyContent: "space-between",
            gap: 2, flexWrap: "wrap",
          }}
        >
          <Stack direction="row" gap={1.5} alignItems="center">
            <Box
              sx={{
                width: 44, height: 44, borderRadius: 2,
                bgcolor: alpha("#fff", 0.1),
                border: `1.5px solid ${alpha("#fff", 0.18)}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                color: "#fff",
              }}
            >
              <ShieldOutlinedIcon />
            </Box>

            <Box>
              <Typography sx={{ color: alpha("#fff", 0.5), fontSize: "0.68rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>
                {t("teacherProctoringPanel.header.label")}
              </Typography>
              <Typography sx={{ color: "#fff", fontWeight: 800, fontSize: "1.05rem", lineHeight: 1.2, mt: 0.2 }}>
                {data?.examTitle || t("teacherProctoringPanel.header.examFallback", { examId })}
              </Typography>
              <Typography sx={{ color: alpha("#fff", 0.55), fontSize: "0.75rem", mt: 0.3 }}>
                {t("teacherProctoringPanel.header.studentCountAndSort", {
                  count: data?.totalStudents ?? 0,
                })}
              </Typography>
            </Box>
          </Stack>

          <Button
            variant="outlined"
            onClick={load}
            startIcon={<RefreshRoundedIcon />}
            sx={{
              textTransform: "none", borderRadius: 2,
              borderColor: alpha("#fff", 0.28), color: "#fff", fontWeight: 700,
              "&:hover": { borderColor: alpha("#fff", 0.55), bgcolor: alpha("#fff", 0.08) },
            }}
          >
            {t("teacherProctoringPanel.refresh")}
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ borderRadius: 2, mb: 2.5 }} onClose={() => setError("")}>
          {error}
        </Alert>
      )}

      {/* ÖZET KARTLARI */}
      <Stack direction={{ xs: "column", md: "row" }} gap={1.5} sx={{ mb: 2.5 }}>
        {STATUS_ORDER.slice().reverse().map((statusKey) => (
          <StatusSummaryCard
            key={statusKey}
            statusKey={statusKey}
            count={statusCounts[statusKey] || 0}
            total={data?.totalStudents || 0}
            t={t}
          />
        ))}
      </Stack>

      {/* RİSK EŞİK LEGEND */}
      <Box
        sx={{
          mb: 2.5, p: 2, borderRadius: 2,
          bgcolor: alpha(theme.palette.text.primary, isDark ? 0.04 : 0.02),
          border: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Stack direction="row" gap={1} alignItems="center" sx={{ mb: 1.2 }}>
          <InfoOutlinedIcon sx={{ fontSize: 18, color: "text.secondary" }} />
          <Typography sx={{ fontWeight: 800, fontSize: "0.82rem" }}>
            {t("teacherProctoringPanel.thresholdsLegend")}
          </Typography>
        </Stack>
        <Stack direction="row" gap={2} flexWrap="wrap">
          {STATUS_ORDER.slice().reverse().map((statusKey) => {
            const meta = STATUS_META[statusKey];
            return (
              <Stack key={statusKey} direction="row" gap={0.8} alignItems="center">
                <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: meta.color }} />
                <Typography sx={{ fontSize: "0.78rem", color: "text.secondary" }}>
                  <strong style={{ color: meta.color }}>
                    {t(`teacherProctoringPanel.status.${statusKey}.label`)}
                  </strong>{" "}
                  · {t(`teacherProctoringPanel.status.${statusKey}.description`)}
                </Typography>
              </Stack>
            );
          })}
        </Stack>
      </Box>

      {/* FİLTRELER */}
      <Stack direction={{ xs: "column", md: "row" }} gap={1.5} sx={{ mb: 2 }}>
        <TextField
          size="small"
          placeholder={t("teacherProctoringPanel.filters.searchPlaceholder")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          fullWidth
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
          sx={{ flex: 1.5, "& .MuiOutlinedInput-root": { borderRadius: 2 } }}
        />

        <FormControl size="small" sx={{ minWidth: 180, "& .MuiOutlinedInput-root": { borderRadius: 2 } }}>
          <InputLabel>{t("teacherProctoringPanel.filters.statusLabel")}</InputLabel>
          <Select
            value={statusFilter}
            label={t("teacherProctoringPanel.filters.statusLabel")}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <MenuItem value="ALL">{t("teacherProctoringPanel.filters.statusAll")}</MenuItem>
            {STATUS_ORDER.map((key) => (
              <MenuItem key={key} value={key}>
                {t(`teacherProctoringPanel.status.${key}.label`)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 200, "& .MuiOutlinedInput-root": { borderRadius: 2 } }}>
          <InputLabel>{t("teacherProctoringPanel.filters.sortLabel")}</InputLabel>
          <Select
            value={sortMode}
            label={t("teacherProctoringPanel.filters.sortLabel")}
            onChange={(e) => setSortMode(e.target.value)}
            startAdornment={
              <InputAdornment position="start">
                <SortRoundedIcon fontSize="small" />
              </InputAdornment>
            }
          >
            <MenuItem value="RISK_DESC">{t("teacherProctoringPanel.filters.sortRiskDesc")}</MenuItem>
            <MenuItem value="RISK_ASC">{t("teacherProctoringPanel.filters.sortRiskAsc")}</MenuItem>
            <MenuItem value="EVENT_COUNT">{t("teacherProctoringPanel.filters.sortEventCount")}</MenuItem>
            <MenuItem value="USERNAME">{t("teacherProctoringPanel.filters.sortUsername")}</MenuItem>
          </Select>
        </FormControl>
      </Stack>

      {/* TABLO */}
      <Box
        sx={{
          bgcolor: "background.paper", borderRadius: 2,
          border: `1.5px solid ${theme.palette.divider}`,
          overflow: "hidden",
        }}
      >
        {filteredItems.length === 0 ? (
          <Box sx={{ p: 4, textAlign: "center" }}>
            <Typography sx={{ color: "text.disabled", fontWeight: 600 }}>
              {data?.totalStudents === 0
                ? t("teacherProctoringPanel.table.emptyNoData")
                : t("teacherProctoringPanel.table.emptyFiltered")}
            </Typography>
          </Box>
        ) : (
          <Box sx={{ overflow: "auto" }}>
            {/* Header row */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "minmax(160px, 1.4fr) minmax(140px, 1fr) minmax(160px, 1.1fr) 90px 80px minmax(120px, 1fr) 100px",
                bgcolor: isDark ? alpha(theme.palette.background.paper, 0.6) : alpha("#F8FAFC", 1),
                borderBottom: `2px solid ${theme.palette.divider}`,
                minWidth: 900,
              }}
            >
              {tableHeaders.map((h, idx) => (
                <Box key={idx} sx={{ px: 2, py: 1.3, textAlign: idx === 6 ? "right" : "left" }}>
                  <Typography sx={{ fontSize: "0.68rem", fontWeight: 800, color: "text.disabled", letterSpacing: "0.07em", textTransform: "uppercase" }}>
                    {h}
                  </Typography>
                </Box>
              ))}
            </Box>

            {/* Rows */}
            {filteredItems.map((row, idx) => (
              <Box
                key={row.studentId}
                onClick={() => setDrawerStudent(row)}
                sx={{
                  display: "grid",
                  gridTemplateColumns: "minmax(160px, 1.4fr) minmax(140px, 1fr) minmax(160px, 1.1fr) 90px 80px minmax(120px, 1fr) 100px",
                  minWidth: 900,
                  borderBottom: `1px solid ${theme.palette.divider}`,
                  bgcolor: idx % 2 === 0 ? "transparent" : alpha(theme.palette.text.primary, isDark ? 0.025 : 0.01),
                  transition: "background 0.15s",
                  cursor: "pointer",
                  "&:hover": { bgcolor: alpha(theme.palette.primary.main, isDark ? 0.07 : 0.04) },
                  "&:last-of-type": { borderBottom: "none" },
                }}
              >
                <Box sx={{ px: 2, py: 1.6, display: "flex", flexDirection: "column", justifyContent: "center" }}>
                  <Typography sx={{ fontWeight: 800, fontSize: "0.9rem" }}>{row.username}</Typography>
                  <Typography sx={{ fontSize: "0.7rem", color: "text.disabled" }}>
                    {t("teacherProctoringPanel.table.studentIdLabel")} {row.studentId}
                  </Typography>
                </Box>

                <Box sx={{ px: 2, py: 1.6, display: "flex", alignItems: "center" }}>
                  <RiskBar value={row.riskScore} statusKey={row.status} />
                </Box>

                <Box sx={{ px: 2, py: 1.6, display: "flex", alignItems: "center" }}>
                  <StatusBadge statusKey={row.status} t={t} />
                </Box>

                <Box sx={{ px: 2, py: 1.6, display: "flex", alignItems: "center" }}>
                  <Typography sx={{ fontWeight: 700, fontSize: "0.88rem" }}>{row.eventCount}</Typography>
                </Box>

                <Box sx={{ px: 2, py: 1.6, display: "flex", alignItems: "center" }}>
                  <Typography sx={{ fontWeight: 700, fontSize: "0.88rem", color: "text.secondary" }}>
                    {row.sessionCount}
                  </Typography>
                </Box>

                <Box sx={{ px: 2, py: 1.6, display: "flex", alignItems: "center" }}>
                  <Typography sx={{ fontSize: "0.82rem", color: "text.secondary" }}>
                    {formatRelativeTime(row.lastEventAt, t, locale)}
                  </Typography>
                </Box>

                <Box sx={{ px: 2, py: 1.6, display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                  <Tooltip title={t("teacherProctoringPanel.table.openDetail")}>
                    <IconButton
                      size="small"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDrawerStudent(row);
                      }}
                      sx={{ border: "1px solid", borderColor: "divider", borderRadius: "10px" }}
                    >
                      <OpenInFullRoundedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Box>

      <Typography sx={{ mt: 1.5, fontSize: "0.74rem", color: "text.disabled", textAlign: "right" }}>
        {t("teacherProctoringPanel.table.footerCount", {
          shown: filteredItems.length,
          total: data?.totalStudents ?? 0,
        })}
      </Typography>

      {/* Drawer */}
      <StudentDetailDrawer
        examId={examId}
        studentRow={drawerStudent}
        onClose={() => setDrawerStudent(null)}
        t={t}
        locale={locale}
      />
    </Box>
  );
}