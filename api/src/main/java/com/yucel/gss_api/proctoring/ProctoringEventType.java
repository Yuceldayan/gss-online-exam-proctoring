package com.yucel.gss_api.proctoring;

import java.util.Set;

/**
 * Backend ile frontend arasında ortak event_type değerleri.
 *
 * Frontend tarafında karşılığı:
 *   src/proctoring/browserGuards.js → PROCTORING_EVENT_TYPES
 *
 * İki taraf da BU İSİMLERLE konuşmalı, yoksa DB'de inconsistent kayıtlar birikir.
 *
 * Yeni event tipi eklerken:
 *   1) Buraya constant ekle
 *   2) ALLOWED set'ine ekle (whitelist validation)
 *   3) ProctoringSeverity.DEFAULT_SEVERITY map'ine ağırlık tanımla
 *   4) Frontend tarafında PROCTORING_EVENT_TYPES'a aynı string ile ekle
 *
 * Faz 2 (Mayıs 2026) — Nesne tabanlı proctoring katmanı genişletildi:
 *   TABLET_DETECTED ve HEADPHONES_DETECTED YOLOv8-OIV7 ile geldi.
 *   Defense in depth: bir saldırgan telefonu saklasa bile tablet veya
 *   kulaklık tespit edilebilir.
 */
public final class ProctoringEventType {

    // ─── Davranış sinyalleri (Hafta 4 Adım 1) ───
    public static final String PAGE_HIDDEN                     = "PAGE_HIDDEN";
    public static final String WINDOW_BLUR                     = "WINDOW_BLUR";
    public static final String WINDOW_FOCUS                    = "WINDOW_FOCUS";
    public static final String FULLSCREEN_EXIT                 = "FULLSCREEN_EXIT";
    public static final String FULLSCREEN_REENTER_FAILED       = "FULLSCREEN_REENTER_FAILED";
    public static final String FULLSCREEN_VIOLATION_TERMINATED = "FULLSCREEN_VIOLATION_TERMINATED";
    public static final String COPY_ATTEMPT                    = "COPY_ATTEMPT";
    public static final String PASTE_ATTEMPT                   = "PASTE_ATTEMPT";
    public static final String CUT_ATTEMPT                     = "CUT_ATTEMPT";
    public static final String RIGHT_CLICK_ATTEMPT             = "RIGHT_CLICK_ATTEMPT";
    public static final String KEYBOARD_SHORTCUT_BLOCKED       = "KEYBOARD_SHORTCUT_BLOCKED";

    // ─── Görsel sinyaller (Hafta 4 Adım 2 — webcam snapshot proctoring) ───
    public static final String FACE_MISSING                    = "FACE_MISSING";
    public static final String MULTI_FACE                      = "MULTI_FACE";
    public static final String IDENTITY_MISMATCH               = "IDENTITY_MISMATCH";

    // ─── İşitsel (Hafta 4 Adım 3 — mikrofon amplitude) ───
    public static final String AUDIO_SPIKE                     = "AUDIO_SPIKE";

    // ─── Nesne tespiti (YOLOv8) ───
    public static final String PHONE_DETECTED                  = "PHONE_DETECTED";       // Hafta 6.1 (COCO → OIV7'ye taşındı)
    public static final String TABLET_DETECTED                 = "TABLET_DETECTED";      // Faz 2 (OIV7)
    public static final String HEADPHONES_DETECTED             = "HEADPHONES_DETECTED";  // Faz 2 (OIV7)

    /**
     * Whitelist — sadece bu tip event'ler DB'ye yazılabilir.
     * Bilinmeyen tipler ProctoringService tarafında 403 ile reddedilir.
     */
    public static final Set<String> ALLOWED = Set.of(
            PAGE_HIDDEN, WINDOW_BLUR, WINDOW_FOCUS,
            FULLSCREEN_EXIT, FULLSCREEN_REENTER_FAILED, FULLSCREEN_VIOLATION_TERMINATED,
            COPY_ATTEMPT, PASTE_ATTEMPT, CUT_ATTEMPT,
            RIGHT_CLICK_ATTEMPT, KEYBOARD_SHORTCUT_BLOCKED,
            FACE_MISSING, MULTI_FACE, IDENTITY_MISMATCH,
            AUDIO_SPIKE,
            PHONE_DETECTED, TABLET_DETECTED, HEADPHONES_DETECTED
    );

    public static boolean isValid(String type) {
        return type != null && ALLOWED.contains(type);
    }

    private ProctoringEventType() {
        // utility class — instantiation engellendi
    }
}