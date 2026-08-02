// src/proctoring/browserGuards.js
//
// Hafta 4 Adım 1 — Tarayıcı seviyesi proctoring guard'ları
//
// Sınav süresince öğrencinin yapamayacağı şeyleri engeller ve event olarak loglar:
//   - Sayfa gizleme (Alt-Tab, sekmeyi gizle)
//   - Pencere odağı kaybı
//   - Fullscreen modundan çıkış
//   - Kopyala / yapıştır / kes
//   - Sağ tık menüsü
//   - Bloklu klavye kısayolları:
//       • Clipboard / action: Ctrl + C/V/X/A/U/P/S
//       • DevTools (Win/Linux): Ctrl + Shift + I/J/C/K, F12
//       • DevTools (macOS):    Cmd  + Option + I/J/C/K
//
// Tüm DevTools kısayolları YALNIZCA production build'de bloklu.
// Dev modunda bırakılmıştır ki geliştirici sayfayı debug edebilsin.
//
// SABİTLER:
//   PROCTORING_EVENT_TYPES — backend ProctoringEventType.ALLOWED ile BİREBİR eşleşir.
//   Yeni event tipi eklerken:
//     1) Buraya constant ekle (tek source of truth)
//     2) Backend ProctoringEventType.ALLOWED set'ine ekle
//     3) Backend ProctoringSeverity.DEFAULT_SEVERITY map'ine ağırlık tanımla
//     4) TeacherProctoringPanel EVENT_CATEGORIES içine uygun kategoriye ekle
//
// FAZ 2 GÜNCELLEMESİ (Mayıs 2026):
//   - FULLSCREEN_REENTER_FAILED, FULLSCREEN_VIOLATION_TERMINATED, AUDIO_SPIKE
//     ve snapshot/object detection event'leri sabit olarak tanımlandı.
//     Daha önce ExamPage / snapshot.jsx içinde inline string olarak vardı —
//     typo riski taşıyordu. Artık tek yerden import ediliyor.

export const PROCTORING_EVENT_TYPES = Object.freeze({
  // ─── Davranış sinyalleri ───
  PAGE_HIDDEN:                     "PAGE_HIDDEN",
  WINDOW_BLUR:                     "WINDOW_BLUR",
  WINDOW_FOCUS:                    "WINDOW_FOCUS",
  FULLSCREEN_EXIT:                 "FULLSCREEN_EXIT",
  FULLSCREEN_REENTER_FAILED:       "FULLSCREEN_REENTER_FAILED",
  FULLSCREEN_VIOLATION_TERMINATED: "FULLSCREEN_VIOLATION_TERMINATED",
  COPY_ATTEMPT:                    "COPY_ATTEMPT",
  PASTE_ATTEMPT:                   "PASTE_ATTEMPT",
  CUT_ATTEMPT:                     "CUT_ATTEMPT",
  RIGHT_CLICK_ATTEMPT:             "RIGHT_CLICK_ATTEMPT",
  KEYBOARD_SHORTCUT_BLOCKED:       "KEYBOARD_SHORTCUT_BLOCKED",

  // ─── Görsel sinyaller (snapshot.jsx içinde de kullanılır) ───
  FACE_MISSING:                    "FACE_MISSING",
  MULTI_FACE:                      "MULTI_FACE",
  IDENTITY_MISMATCH:               "IDENTITY_MISMATCH",

  // ─── İşitsel (audioGuard.js içinde tetiklenir) ───
  AUDIO_SPIKE:                     "AUDIO_SPIKE",

  // ─── Nesne tespiti (snapshot.jsx içinde de kullanılır) ───
  PHONE_DETECTED:                  "PHONE_DETECTED",
  TABLET_DETECTED:                 "TABLET_DETECTED",
  HEADPHONES_DETECTED:             "HEADPHONES_DETECTED",
});

export function registerBrowserGuards({ onEvent, onFullscreenExit }) {
  if (typeof onEvent !== "function") {
    throw new Error("registerBrowserGuards requires an onEvent callback");
  }

  // Vite dev modu — DevTools kısayolları sadece production'da bloklu
  const isDev =
    typeof import.meta !== "undefined" &&
    import.meta.env &&
    import.meta.env.DEV;

  // ─── Visibility / Focus ────────────────────────────────────
  const handleVisibilityChange = () => {
    if (document.hidden) {
      onEvent(PROCTORING_EVENT_TYPES.PAGE_HIDDEN, { hidden: true });
    }
  };

  const handleWindowBlur = () => {
    onEvent(PROCTORING_EVENT_TYPES.WINDOW_BLUR, {
      activeElement: document.activeElement?.tagName || null,
    });
  };

  const handleWindowFocus = () => {
    onEvent(PROCTORING_EVENT_TYPES.WINDOW_FOCUS, {});
  };

  // ─── Fullscreen ────────────────────────────────────────────
  const handleFullscreenChange = () => {
    const inFullscreen = !!document.fullscreenElement;
    if (!inFullscreen) {
      onEvent(PROCTORING_EVENT_TYPES.FULLSCREEN_EXIT, { fullscreen: false });
      if (typeof onFullscreenExit === "function") {
        onFullscreenExit();
      }
    }
  };

  // ─── Clipboard / Right-click ───────────────────────────────
  const handleCopy = (e) => {
    e.preventDefault();
    onEvent(PROCTORING_EVENT_TYPES.COPY_ATTEMPT, {});
  };

  const handlePaste = (e) => {
    e.preventDefault();
    onEvent(PROCTORING_EVENT_TYPES.PASTE_ATTEMPT, {});
  };

  const handleCut = (e) => {
    e.preventDefault();
    onEvent(PROCTORING_EVENT_TYPES.CUT_ATTEMPT, {});
  };

  const handleContextMenu = (e) => {
    e.preventDefault();
    onEvent(PROCTORING_EVENT_TYPES.RIGHT_CLICK_ATTEMPT, {});
  };

  // ─── Keyboard shortcuts ────────────────────────────────────
  const handleKeyDown = (e) => {
    const key = (e.key || "").toLowerCase();

    // Her ortamda bloklu: kopyala/yapıştır/kes, seçim, view-source, print, save
    const isBlockedClipboardOrAction =
      e.ctrlKey && ["c", "v", "x", "a", "u", "p", "s"].includes(key);

    // DevTools (Windows/Linux) — Ctrl+Shift+I/J/C/K
    const isBlockedDevToolsWin =
      e.ctrlKey && e.shiftKey && ["i", "j", "c", "k"].includes(key);

    // DevTools (macOS) — Cmd+Option+I/J/C/K
    const isBlockedDevToolsMac =
      e.metaKey && e.altKey && ["i", "j", "c", "k"].includes(key);

    // Klasik F12 DevTools tuşu
    const isBlockedF12 = key === "f12";

    const blocked =
      isBlockedClipboardOrAction ||
      (!isDev && isBlockedDevToolsWin) ||
      (!isDev && isBlockedDevToolsMac) ||
      (!isDev && isBlockedF12);

    if (blocked) {
      e.preventDefault();
      onEvent(PROCTORING_EVENT_TYPES.KEYBOARD_SHORTCUT_BLOCKED, {
        key,
        ctrlKey: !!e.ctrlKey,
        shiftKey: !!e.shiftKey,
        altKey: !!e.altKey,
        metaKey: !!e.metaKey,
      });
    }
  };

  // ─── Register listeners ────────────────────────────────────
  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("blur", handleWindowBlur);
  window.addEventListener("focus", handleWindowFocus);
  document.addEventListener("fullscreenchange", handleFullscreenChange);
  document.addEventListener("copy", handleCopy);
  document.addEventListener("paste", handlePaste);
  document.addEventListener("cut", handleCut);
  document.addEventListener("contextmenu", handleContextMenu);
  document.addEventListener("keydown", handleKeyDown);

  // ─── Cleanup ──────────────────────────────────────────────
  return () => {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    window.removeEventListener("blur", handleWindowBlur);
    window.removeEventListener("focus", handleWindowFocus);
    document.removeEventListener("fullscreenchange", handleFullscreenChange);
    document.removeEventListener("copy", handleCopy);
    document.removeEventListener("paste", handlePaste);
    document.removeEventListener("cut", handleCut);
    document.removeEventListener("contextmenu", handleContextMenu);
    document.removeEventListener("keydown", handleKeyDown);
  };
}