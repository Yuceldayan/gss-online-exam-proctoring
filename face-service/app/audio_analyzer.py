"""Ses düzeyi analiz modülü — Sınav Gözetim Sistemi.

Frontend (Web Audio API) her snapshot ile birlikte ses metriklerini gönderir:
  - audio_level_db: anlık ses seviyesi (dBFS, -100 ile 0 arası)
  - audio_rms: RMS değeri (0.0 - 1.0)

Bu modül gelen verileri analiz eder:
  1. Ses seviyesi eşik kontrolü (spike detection)
  2. Sürekli gürültü tespiti (öğrenci birisiyle konuşuyor olabilir)
  3. Oturum bazlı ses geçmişi (trend analizi)

Mimari kararlar:
  - Ses verisi ham audio chunk olarak DEĞİL, metrikleri olarak gelir.
    Nedeni: base64 audio chunk'ı göndermek bant genişliği açısından
    pahalı ve gereksiz. Browser'ın Web Audio API'si zaten decibel
    ölçümü yapabiliyor, biz sonuçları analiz ediyoruz.
  - Analiz sunucu tarafında yapılır çünkü:
    (a) Eşik değerleri merkezi olarak yönetilir
    (b) Öğrenci tarafından manipüle edilemez
    (c) Oturum geçmişi tutulabilir (trend tespiti)
"""
import logging
import time
from collections import defaultdict, deque
from dataclasses import dataclass, field
from typing import Dict, List, Optional

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Ses analizi eşik değerleri
# ─────────────────────────────────────────────────────────────────────────────
# dBFS (decibels relative to full scale):
#   -100 dB → sessizlik
#   -60 dB  → çok hafif arka plan gürültüsü
#   -40 dB  → normal oda gürültüsü
#   -30 dB  → konuşma sesi (yakın)
#   -20 dB  → yüksek sesli konuşma
#   -10 dB  → bağırma / müzik
#     0 dB  → maksimum (clipping)
# ─────────────────────────────────────────────────────────────────────────────

# Ani ses artışı eşiği — bu seviyenin üstü "spike"
SPIKE_THRESHOLD_DB = -30.0

# Sürekli gürültü eşiği — bu seviyenin üstünde kalan ortalama
# "birisi konuşuyor" olarak değerlendirilir
SUSTAINED_NOISE_THRESHOLD_DB = -35.0

# Sürekli gürültü pencere boyutu (saniye)
# Son N saniyedeki ortalama bu eşiğin üstündeyse uyarı
SUSTAINED_NOISE_WINDOW_SEC = 10.0

# Sessizlik eşiği — bu seviyenin altında mikrofon kapalı olabilir
SILENCE_THRESHOLD_DB = -80.0

# Oturum geçmişi maksimum uzunluğu (snapshot sayısı)
MAX_HISTORY_LENGTH = 500


@dataclass
class AudioMetrics:
    """Frontend'den gelen anlık ses metrikleri."""
    audio_level_db: float = -100.0   # dBFS (-100 ile 0 arası)
    audio_rms: float = 0.0           # RMS (0.0 - 1.0)
    timestamp: float = 0.0           # Unix timestamp (saniye)


@dataclass
class AudioAnalysisResult:
    """Ses analizi sonucu — /analyze response'una eklenir.

    Attributes:
        audio_anomaly: Herhangi bir ses anomalisi var mı?
        anomaly_type: Anomali türü:
            - None: normal
            - "spike": ani yüksek ses
            - "sustained_noise": sürekli gürültü (konuşma?)
            - "mic_off": mikrofon kapalı veya çalışmıyor
        audio_level_db: Ölçülen ses seviyesi
        avg_level_db: Son N saniyedeki ortalama ses seviyesi
        spike_count: Oturum boyunca toplam spike sayısı
        severity: Anomali şiddeti (1-5)
            1: hafif (tek spike)
            2: orta (birkaç spike)
            3: ciddi (sürekli gürültü)
            4: yüksek (çok sayıda spike + sürekli gürültü)
            5: kritik (mikrofon kapatılmış)
    """
    audio_anomaly: bool = False
    anomaly_type: Optional[str] = None
    audio_level_db: float = -100.0
    avg_level_db: float = -100.0
    spike_count: int = 0
    severity: int = 0


class AudioAnalyzer:
    """Oturum bazlı ses analiz motoru.

    Her proctoring oturumu (session) için ayrı bir geçmiş tutar.
    Oturum sonlandığında geçmiş temizlenir.

    Kullanım:
        analyzer = AudioAnalyzer()
        result = analyzer.analyze(session_id=123, metrics=AudioMetrics(...))
    """

    def __init__(
        self,
        spike_threshold_db: float = SPIKE_THRESHOLD_DB,
        sustained_noise_threshold_db: float = SUSTAINED_NOISE_THRESHOLD_DB,
        sustained_noise_window_sec: float = SUSTAINED_NOISE_WINDOW_SEC,
        silence_threshold_db: float = SILENCE_THRESHOLD_DB,
    ):
        self.spike_threshold_db = spike_threshold_db
        self.sustained_noise_threshold_db = sustained_noise_threshold_db
        self.sustained_noise_window_sec = sustained_noise_window_sec
        self.silence_threshold_db = silence_threshold_db

        # session_id → geçmiş ölçümler
        self._history: Dict[int, deque] = defaultdict(
            lambda: deque(maxlen=MAX_HISTORY_LENGTH)
        )
        # session_id → toplam spike sayısı
        self._spike_counts: Dict[int, int] = defaultdict(int)

    def analyze(
        self,
        session_id: int,
        metrics: AudioMetrics,
    ) -> AudioAnalysisResult:
        """Anlık ses metriklerini analiz et.

        Args:
            session_id: Proctoring oturum ID'si.
            metrics: Frontend'den gelen ses metrikleri.

        Returns:
            AudioAnalysisResult — anomali durumu ve detayları.
        """
        now = metrics.timestamp if metrics.timestamp > 0 else time.time()
        db = metrics.audio_level_db

        # Geçmişe ekle
        self._history[session_id].append((now, db))

        # ── 1. Mikrofon kapalı kontrolü ──
        if db <= self.silence_threshold_db:
            # Son birkaç ölçümün hepsi sessiz mi kontrol et
            recent = list(self._history[session_id])
            silent_streak = sum(
                1 for _, level in recent[-5:]
                if level <= self.silence_threshold_db
            )
            if silent_streak >= 5:
                logger.warning(
                    "Session %d: mikrofon kapalı (son 5 ölçüm < %.0f dB)",
                    session_id, self.silence_threshold_db,
                )
                return AudioAnalysisResult(
                    audio_anomaly=True,
                    anomaly_type="mic_off",
                    audio_level_db=db,
                    avg_level_db=db,
                    spike_count=self._spike_counts[session_id],
                    severity=5,
                )

        # ── 2. Spike kontrolü ──
        is_spike = db > self.spike_threshold_db
        if is_spike:
            self._spike_counts[session_id] += 1
            logger.info(
                "Session %d: ses spike (%.1f dB, toplam=%d)",
                session_id, db, self._spike_counts[session_id],
            )

        # ── 3. Sürekli gürültü kontrolü ──
        avg_db = self._compute_recent_average(session_id, now)
        is_sustained = avg_db > self.sustained_noise_threshold_db

        # ── Sonuç oluşturma ──
        total_spikes = self._spike_counts[session_id]

        if is_sustained and is_spike:
            severity = 4
            anomaly_type = "sustained_noise"
        elif is_sustained:
            severity = 3
            anomaly_type = "sustained_noise"
        elif is_spike and total_spikes >= 3:
            severity = 2
            anomaly_type = "spike"
        elif is_spike:
            severity = 1
            anomaly_type = "spike"
        else:
            return AudioAnalysisResult(
                audio_anomaly=False,
                audio_level_db=db,
                avg_level_db=avg_db,
                spike_count=total_spikes,
                severity=0,
            )

        return AudioAnalysisResult(
            audio_anomaly=True,
            anomaly_type=anomaly_type,
            audio_level_db=db,
            avg_level_db=avg_db,
            spike_count=total_spikes,
            severity=severity,
        )

    def _compute_recent_average(
        self, session_id: int, now: float
    ) -> float:
        """Son N saniyedeki ortalama ses seviyesini hesapla."""
        history = self._history[session_id]
        if not history:
            return -100.0

        cutoff = now - self.sustained_noise_window_sec
        recent_levels = [
            level for ts, level in history
            if ts >= cutoff and level > self.silence_threshold_db
        ]

        if not recent_levels:
            return -100.0

        return sum(recent_levels) / len(recent_levels)

    def clear_session(self, session_id: int) -> None:
        """Oturum bittiğinde geçmişi temizle — bellek sızıntısını önle."""
        self._history.pop(session_id, None)
        self._spike_counts.pop(session_id, None)
        logger.info("Session %d: ses geçmişi temizlendi.", session_id)

    def get_session_summary(self, session_id: int) -> dict:
        """Oturum boyunca ses özeti — raporlama için."""
        history = self._history.get(session_id, deque())
        if not history:
            return {
                "total_samples": 0,
                "total_spikes": 0,
                "avg_db": -100.0,
                "max_db": -100.0,
                "min_db": -100.0,
            }

        levels = [level for _, level in history]
        return {
            "total_samples": len(levels),
            "total_spikes": self._spike_counts.get(session_id, 0),
            "avg_db": sum(levels) / len(levels),
            "max_db": max(levels),
            "min_db": min(levels),
        }
