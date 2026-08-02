// src/pages/proctoring/useProctoring.js
//
// Proctoring session yönetim hook'u.
//
// ExamPage bu hook'u şu API ile kullanır:
//   const { start, stop, requestFullscreen, emitEvent, sessionId } =
//     useProctoring(examId, { onFullscreenExit, onPageHidden });
//
// Ne yapar:
//   - start()            → POST /api/proctoring/start  → sessionId alır
//   - stop()             → POST /api/proctoring/finish → session kapatır
//   - emitEvent(...)     → POST /api/proctoring/event  → olay kaydı
//   - requestFullscreen()→ document.documentElement.requestFullscreen()
//   - Browser guard'ları  → fullscreen exit + page visibility dinler
//
// NOT: Bu hook webcam/mikrofon AÇMAZ. Webcam → snapshot.jsx, Mikrofon → audioGuard.js.

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/http";

/**
 * Proctoring session yönetim hook'u.
 *
 * @param {string|number} examId — Sınav ID'si
 * @param {Object} options
 *   - onFullscreenExit()  — Tam ekrandan çıkıldığında çağrılır
 *   - onPageHidden()      — Sayfa gizlendiğinde (tab değişimi) çağrılır
 * @returns {{ start, stop, requestFullscreen, emitEvent, sessionId }}
 */
export function useProctoring(examId, options = {}) {
  const [sessionId, setSessionId] = useState(null);
  const sessionIdRef = useRef(null);

  // Options'ı ref'te tut — stale closure önlemi
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  // ─────────────────────────────────────────────────────────────────────
  // start() — Proctoring session başlat
  // ─────────────────────────────────────────────────────────────────────
  const start = useCallback(async () => {
    const result = await api.post(`/api/proctoring/start?examId=${Number(examId)}`);
    const sid = result?.sessionId ?? result?.session_id ?? result;
    const parsedSid = typeof sid === "object" ? sid?.sessionId : sid;
    setSessionId(parsedSid);
    sessionIdRef.current = parsedSid;
    return parsedSid;
  }, [examId]);

  // ─────────────────────────────────────────────────────────────────────
  // stop() — Proctoring session bitir
  // ─────────────────────────────────────────────────────────────────────
  const stop = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    try {
      await api.post(`/api/proctoring/finish?sessionId=${sid}`);
    } catch (err) {
      console.warn("Proctoring finish warning:", err);
    } finally {
      setSessionId(null);
      sessionIdRef.current = null;
    }
  }, []);

  // ─────────────────────────────────────────────────────────────────────
  // requestFullscreen()
  // ─────────────────────────────────────────────────────────────────────
  const requestFullscreen = useCallback(async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    }
  }, []);

  // ─────────────────────────────────────────────────────────────────────
  // emitEvent() — Proctoring olay kaydı
  // ─────────────────────────────────────────────────────────────────────
  const emitEvent = useCallback(
    async (eventType, metadata, severity) => {
      const sid = sessionIdRef.current;
      if (!sid) {
        console.warn("emitEvent skipped — no sessionId");
        return;
      }
      try {
        await api.post("/api/proctoring/event", {
          sessionId: sid,
          examId: Number(examId),
          eventType,
          severity: severity ?? 10,
          metadata:
            typeof metadata === "string"
              ? metadata
              : JSON.stringify(metadata ?? {}),
        });
      } catch (err) {
        console.warn(`emitEvent(${eventType}) failed:`, err);
      }
    },
    [examId]
  );

  // ─────────────────────────────────────────────────────────────────────
  // Browser Guards — fullscreen exit + page visibility
  // ─────────────────────────────────────────────────────────────────────
  useEffect(() => {
    function handleFullscreenChange() {
      if (!document.fullscreenElement) {
        if (typeof optionsRef.current?.onFullscreenExit === "function") {
          optionsRef.current.onFullscreenExit();
        }
      }
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        if (typeof optionsRef.current?.onPageHidden === "function") {
          optionsRef.current.onPageHidden();
        }
      }
    }

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return { start, stop, requestFullscreen, emitEvent, sessionId };
}

export default useProctoring;