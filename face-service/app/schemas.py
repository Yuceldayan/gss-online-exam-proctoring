"""İstek ve cevap modelleri (Pydantic v2) — Geliştirilmiş Versiyon.

Yeni alanlar:
  - laptop_detected / laptop_confidence (Faz 2 v2)
  - audio_* alanları (ses analizi)
  - face_quality (yüz kalite metrikleri)
  - detection_boxes (nesne bounding box'ları)
"""
from typing import Dict, List, Optional

from pydantic import BaseModel, Field


# ─────────────────────────────────────────────────────────────────────────────
# Enroll
# ─────────────────────────────────────────────────────────────────────────────
class EnrollRequest(BaseModel):
    image_base64: str = Field(
        ...,
        description="JPEG/PNG görüntü; ham base64 veya 'data:image/...;base64,...' formatı.",
        min_length=10,
    )


class EnrollResponse(BaseModel):
    embedding: List[float] = Field(..., description="L2-normalized 512-d vektör.")
    embedding_dim: int = Field(..., description="Vektör boyutu (Buffalo_L için 512).")


# ─────────────────────────────────────────────────────────────────────────────
# Verify
# ─────────────────────────────────────────────────────────────────────────────
class VerifyRequest(BaseModel):
    reference_image_base64: str = Field(
        ...,
        description="Kayıt anında alınan referans foto (base64).",
        min_length=10,
    )
    live_image_base64: str = Field(
        ...,
        description="Sınav sırasında webcam'den anlık alınan foto (base64).",
        min_length=10,
    )


class VerifyResponse(BaseModel):
    match: bool = Field(..., description="score >= threshold ise true.")
    score: float = Field(..., description="Cosine similarity, aralık [-1, 1].")
    threshold: float = Field(..., description="Eşik (default 0.50).")


# ─────────────────────────────────────────────────────────────────────────────
# Health
# ─────────────────────────────────────────────────────────────────────────────
class HealthResponse(BaseModel):
    model_config = {"protected_namespaces": ()}

    status: str
    model_loaded: bool
    model_name: str
    verify_threshold: float
    object_detector_ready: bool = False
    audio_analyzer_ready: bool = False
    embedding_cache_size: int = 0


# ─────────────────────────────────────────────────────────────────────────────
# Error
# ─────────────────────────────────────────────────────────────────────────────
class ErrorResponse(BaseModel):
    detail: str


# ─────────────────────────────────────────────────────────────────────────────
# Analyze — Geliştirilmiş
# ─────────────────────────────────────────────────────────────────────────────
class DetectionBoxResponse(BaseModel):
    """Tespit edilen bir nesnenin bounding box bilgisi."""
    category: str = Field(..., description="phone/tablet/laptop/headphones")
    confidence: float = Field(..., description="Tespit güven skoru (0-1)")
    x1: float = Field(..., description="Sol üst x (normalize 0-1)")
    y1: float = Field(..., description="Sol üst y (normalize 0-1)")
    x2: float = Field(..., description="Sağ alt x (normalize 0-1)")
    y2: float = Field(..., description="Sağ alt y (normalize 0-1)")


class FaceQualityResponse(BaseModel):
    """Yüz kalite metrikleri."""
    blur_score: float = Field(0.0, description="Bulanıklık skoru (yüksek=net)")
    brightness: float = Field(0.0, description="Parlaklık (0-255)")
    face_size_ratio: float = Field(0.0, description="Yüz/görüntü alan oranı")
    is_acceptable: bool = Field(True, description="Kalite yeterli mi?")
    issues: List[str] = Field(default_factory=list, description="Kalite sorunları")


class AnalyzeRequest(BaseModel):
    reference_image_base64: str = Field(
        ..., description="Kayıtlı referans foto (base64)", min_length=10
    )
    live_image_base64: str = Field(
        ..., description="Anlık webcam snapshot (base64)", min_length=10
    )
    threshold: float = Field(
        default=0.50,
        description="Yüz eşleştirme eşiği (cosine similarity)",
        ge=0.0, le=1.0,
    )
    # Ses metrikleri — frontend Web Audio API'den gönderir
    session_id: Optional[int] = Field(
        default=None,
        description="Proctoring oturum ID'si (ses analizi geçmişi için)",
    )
    audio_level_db: Optional[float] = Field(
        default=None,
        description="Anlık ses seviyesi (dBFS, -100 ile 0 arası)",
        ge=-100.0, le=0.0,
    )
    audio_rms: Optional[float] = Field(
        default=None,
        description="Ses RMS değeri (0.0 - 1.0)",
        ge=0.0, le=1.0,
    )


class AnalyzeResponse(BaseModel):
    # ── Yüz tespiti ──
    face_count: int = Field(..., description="Görüntüdeki yüz sayısı")
    face_visible: bool = Field(..., description="En az 1 yüz var mı?")
    identity_score: float = Field(..., description="Kayıtlı yüzle benzerlik (0-1)")
    identity_match: bool = Field(..., description="Eşik üstünde mi?")
    threshold: float = Field(..., description="Uygulanan eşik")
    reason: Optional[str] = Field(None, description="Durum açıklaması")
    face_quality: Optional[FaceQualityResponse] = Field(
        None, description="Yüz kalite metrikleri"
    )

    # ── Nesne tespiti ──
    phone_detected: bool = Field(False, description="Telefon tespit edildi mi?")
    phone_confidence: float = Field(0.0, description="Telefon güven skoru")
    tablet_detected: bool = Field(False, description="Tablet tespit edildi mi?")
    tablet_confidence: float = Field(0.0, description="Tablet güven skoru")
    laptop_detected: bool = Field(False, description="Laptop tespit edildi mi?")
    laptop_confidence: float = Field(0.0, description="Laptop güven skoru")
    headphones_detected: bool = Field(False, description="Kulaklık tespit edildi mi?")
    headphones_confidence: float = Field(0.0, description="Kulaklık güven skoru")

    # Detaylı bounding box bilgisi (opsiyonel — frontend gösterebilir)
    detection_boxes: List[DetectionBoxResponse] = Field(
        default_factory=list,
        description="Tespit edilen tüm nesnelerin bounding box'ları",
    )

    # ── Ses analizi ──
    audio_anomaly: bool = Field(False, description="Ses anomalisi var mı?")
    audio_anomaly_type: Optional[str] = Field(
        None, description="spike / sustained_noise / mic_off"
    )
    audio_level_db: float = Field(-100.0, description="Anlık ses seviyesi")
    audio_avg_level_db: float = Field(-100.0, description="Son 10sn ortalama")
    audio_spike_count: int = Field(0, description="Toplam spike sayısı")
    audio_severity: int = Field(0, description="Ses anomali şiddeti (0-5)")

    # ── Baş pozisyonu / bakış yönü (gaze detection) ──
    gaze_looking_down: bool = Field(False, description="Aşağı bakıyor mu? (pitch < -20°)")
    gaze_looking_away: bool = Field(False, description="Yana bakıyor mu? (|yaw| > 30°)")