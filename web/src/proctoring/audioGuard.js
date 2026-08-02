// src/proctoring/audioGuard.js
//
// Hafta 4 Adım 3 — Mikrofon RMS Amplitude (KVKK uyumlu pasif dinleme)
//
// ────────────────────────────────────────────────────────────────────
// KVKK MİMARİ NOTU (jüri sorarsa):
//   • Mikrofon akışı SADECE analiz için kullanılır.
//   • MediaRecorder, MediaStreamRecorder veya benzeri kayıt API'leri
//     YOK. Bu dosya başka hiçbir yere ham ses örneği yazmaz.
//   • Hesaplanan tek değer: RMS amplitude (0–1 arası tek bir Float).
//   • Cleanup'ta hem tracks.stop() hem audioContext.close() çağrılır;
//     cihaza erişim sınav bitiminde derhal kapanır.
// ────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";

const DEFAULT_THRESHOLD = 0.15;          // 0 = sessizlik, 1 = full output. Konuşma ~0.1–0.3
const DEFAULT_COOLDOWN_MS = 3000;        // Spike sonrası 3 sn yeni event tetiklenmez
const DEFAULT_SAMPLE_INTERVAL_MS = 200;  // 5x/saniye RMS hesapla — CPU'ya hafif

/**
 * useMicRms — sürekli RMS amplitude izleme hook'u.
 *
 * @param {boolean} active   Sınav aktif mi? false ise hook uyur, mikrofona dokunmaz.
 * @param {Object}  options
 *   - threshold        (default 0.15) — Spike eşiği
 *   - cooldownMs       (default 3000) — İki spike arası min süre
 *   - sampleIntervalMs (default 200)  — RMS örnekleme periyodu
 *   - onSpike(payload) — Eşik aşıldığında çağrılır. payload: { rms, threshold, timestamp }
 *   - onError(err)     — getUserMedia veya AudioContext hatası
 *
 * @returns { isRunning, currentRms }  — currentRms canlı 0..1, UI'da göstermek isteyene
 */
export function useMicRms(active, options = {}) {
  const {
    threshold = DEFAULT_THRESHOLD,
    cooldownMs = DEFAULT_COOLDOWN_MS,
    sampleIntervalMs = DEFAULT_SAMPLE_INTERVAL_MS,
    onSpike,
    onError,
  } = options;

  const [isRunning, setIsRunning] = useState(false);
  const [currentRms, setCurrentRms] = useState(0);
  const lastSpikeRef = useRef(0);

  useEffect(() => {
    if (!active) return undefined;

    let cancelled = false;
    let audioCtx = null;
    let analyser = null;
    let source = null;
    let stream = null;
    let intervalId = null;

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });

        // Effect cleanup yarışı: cancel olduysa stream'i serbest bırak
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const AudioContextClass =
          window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();

        // Bazı tarayıcılar autoplay policy ile context'i suspend başlatır
        if (audioCtx.state === "suspended") {
          try {
            await audioCtx.resume();
          } catch {
            /* resume hata yutulur — context yine çalışabilir */
          }
        }

        source = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 2048;
        source.connect(analyser);
        // ⚠️ analyser destination'a BAĞLANMAZ — sesi hoparlöre yansıtmayız.

        const buf = new Float32Array(analyser.fftSize);
        setIsRunning(true);

        intervalId = setInterval(() => {
          if (cancelled || !analyser) return;

          // Time-domain örnek (–1..+1 arası floatlar)
          analyser.getFloatTimeDomainData(buf);

          // RMS = sqrt( mean( samples^2 ) )
          let sumSquares = 0;
          for (let i = 0; i < buf.length; i++) {
            sumSquares += buf[i] * buf[i];
          }
          const rms = Math.sqrt(sumSquares / buf.length);
          setCurrentRms(rms);

          // Spike kontrolü + cooldown
          if (rms > threshold) {
            const now = Date.now();
            if (now - lastSpikeRef.current > cooldownMs) {
              lastSpikeRef.current = now;
              if (typeof onSpike === "function") {
                try {
                  onSpike({
                    rms: Number(rms.toFixed(4)),
                    threshold,
                    timestamp: new Date().toISOString(),
                  });
                } catch (cbErr) {
                  console.warn("useMicRms onSpike callback threw:", cbErr);
                }
              }
            }
          }
        }, sampleIntervalMs);
      } catch (err) {
        console.error("Mic RMS init failed:", err);
        if (typeof onError === "function") {
          try {
            onError(err);
          } catch {
            /* yut */
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      setIsRunning(false);

      if (intervalId) clearInterval(intervalId);

      if (source) {
        try { source.disconnect(); } catch { /* zaten kopuk */ }
      }
      if (analyser) {
        try { analyser.disconnect(); } catch { /* zaten kopuk */ }
      }
      if (audioCtx && audioCtx.state !== "closed") {
        audioCtx.close().catch(() => { /* yut */ });
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, threshold, cooldownMs, sampleIntervalMs]);

  return { isRunning, currentRms };
}