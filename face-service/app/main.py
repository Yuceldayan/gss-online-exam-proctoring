"""GSS Face Recognition Microservice — Geliştirilmiş Versiyon.

FastAPI uygulaması. Spring backend tarafından server-to-server çağrılır.
5 endpoint: GET /health, POST /enroll, POST /verify, POST /analyze,
            DELETE /session/{session_id}

Geliştirilmiş Versiyon (Faz 2 v2):
  - Referans embedding cache — her /analyze'da yeniden hesaplanmaz
  - Per-category confidence threshold — telefon 0.25, kulaklık 0.20
  - Laptop tespiti eklendi (OIV7 "Laptop" sınıfı)
  - Yüz kalite skoru (bulanıklık, parlaklık, boyut)
  - Ses analizi entegrasyonu (spike, sürekli gürültü, mikrofon kapalı)
  - TTA (Test-Time Augmentation) — kısmi görünen nesneleri yakalar
  - Bounding box bilgisi response'ta döner
  - detect_all_faces() ile gelişmiş multi-face analizi
"""
import logging
import time
from contextlib import asynccontextmanager
from typing import Dict, List, Optional

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.audio_analyzer import AudioAnalyzer, AudioMetrics
from app.face_engine import (
    FaceEngine,
    FaceEngineError,
    FaceInfo,
    FaceNotFoundError,
    MultipleFacesError,
    _decode_base64_image,
)
from app.object_detector import (
    DetectionResult,
    ObjectDetector,
    DEFAULT_THRESHOLDS,
)
from app.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    DetectionBoxResponse,
    EnrollRequest,
    EnrollResponse,
    ErrorResponse,
    FaceQualityResponse,
    HealthResponse,
    VerifyRequest,
    VerifyResponse,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("gss-face")

# ─────────────────────────────────────────────────────────────────────────────
# Yapılandırma sabitleri
# ─────────────────────────────────────────────────────────────────────────────

# Yüz eşleştirme cosine-similarity eşiği.
# Buffalo_L modeli için:
#   0.40 → permissive (false accept riski ↑)
#   0.50 → dengeli
#   0.65 → konservatif (false reject riski ↑)
VERIFY_THRESHOLD = 0.50

# Nesne tespit modeli — yolov8s daha doğru, yolov8n daha hızlı.
# 5 saniyede 1 frame → hız önemli değil, doğruluk öncelikli.
OBJECT_MODEL_NAME = "yolov8s-oiv7.pt"

# TTA (Test-Time Augmentation) — kısmi görünen nesneleri yakalar.
# ~2x yavaşlatır ama sınav güvenliği öncelikli.
ENABLE_TTA = True

# Çoklu çözünürlük — hem 640 hem 1280'de tarar.
# ~2x yavaş ama küçük/kısmi nesneleri çok daha iyi yakalar.
# Sınav güvenliği öncelikli → açık bırak.
ENABLE_MULTI_SCALE = True

# Görüntü ön-işleme (CLAHE) — karanlık ortamlarda tespit artırır.
ENABLE_PREPROCESSING = True

# ─────────────────────────────────────────────────────────────────────────────
# Global singleton'lar
# ─────────────────────────────────────────────────────────────────────────────
engine: Optional[FaceEngine] = None
object_detector: Optional[ObjectDetector] = None
audio_analyzer: Optional[AudioAnalyzer] = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup'ta modelleri yükle, shutdown'da serbest bırak."""
    global engine, object_detector, audio_analyzer

    # ── InsightFace ──
    logger.info("InsightFace modeli yükleniyor (Buffalo_L)...")
    engine = FaceEngine(model_name="buffalo_l")
    engine.prepare()
    logger.info("InsightFace hazır.")

    # ── YOLOv8 nesne tespit ──
    logger.info("YOLOv8 OIV7 nesne tespit modeli yükleniyor (%s)...", OBJECT_MODEL_NAME)
    object_detector = ObjectDetector(
        model_name=OBJECT_MODEL_NAME,
        thresholds=dict(DEFAULT_THRESHOLDS),
        enable_tta=ENABLE_TTA,
        enable_multi_scale=ENABLE_MULTI_SCALE,
        enable_preprocessing=ENABLE_PREPROCESSING,
    )
    object_detector.prepare()
    logger.info("Nesne tespit hazır.")

    # ── Ses analizi ──
    audio_analyzer = AudioAnalyzer()
    logger.info("Ses analiz modülü hazır.")

    logger.info("═══════════════════════════════════════════════════")
    logger.info("  Tüm modeller hazır. Servis dinliyor.")
    logger.info("  Yüz eşik: %.2f | TTA: %s | MultiScale: %s",
                VERIFY_THRESHOLD, ENABLE_TTA, ENABLE_MULTI_SCALE)
    logger.info("  Nesne eşikleri: %s", DEFAULT_THRESHOLDS)
    logger.info("═══════════════════════════════════════════════════")

    yield

    logger.info("Servis kapatılıyor.")
    engine = None
    object_detector = None
    audio_analyzer = None


app = FastAPI(
    title="GSS Face Recognition Service",
    description=(
        "Yüz tanıma + nesne tespiti (telefon/tablet/laptop/kulaklık) "
        "+ ses analizi — Sınav Gözetim Sistemi"
    ),
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _ensure_ready() -> FaceEngine:
    if engine is None or not engine.is_ready:
        raise HTTPException(
            status_code=503,
            detail="Model henüz yüklenmedi, lütfen birkaç saniye sonra tekrar deneyin.",
        )
    return engine


# ─────────────────────────────────────────────────────────────────────────────
# Nesne tespit helper'ı — soft-fail
# ─────────────────────────────────────────────────────────────────────────────
def _try_detect_objects(
    image_base64: str,
) -> Dict[str, DetectionResult]:
    """Soft-fail nesne tespiti.

    Detector yoksa veya hata atarsa sınavı durdurmaz.
    """
    from app.object_detector import DetectionResult as DR

    empty: Dict[str, DR] = {
        "phone": DR(), "tablet": DR(), "laptop": DR(), "headphones": DR(),
    }

    if object_detector is None or not object_detector.is_ready:
        logger.debug("Object detection skipped — detector not ready")
        return empty
    try:
        return object_detector.detect_objects(image_base64)
    except Exception as e:
        logger.warning("Object detection failed (soft-fail): %s", e)
        return empty


# ─────────────────────────────────────────────────────────────────────────────
# Ses analizi helper'ı — soft-fail
# ─────────────────────────────────────────────────────────────────────────────
def _try_analyze_audio(
    session_id: Optional[int],
    audio_level_db: Optional[float],
    audio_rms: Optional[float],
) -> dict:
    """Soft-fail ses analizi. Veri yoksa veya hata olursa boş sonuç döner."""
    empty = {
        "audio_anomaly": False,
        "audio_anomaly_type": None,
        "audio_level_db": -100.0,
        "audio_avg_level_db": -100.0,
        "audio_spike_count": 0,
        "audio_severity": 0,
    }

    if audio_analyzer is None:
        return empty
    if session_id is None or audio_level_db is None:
        return empty

    try:
        metrics = AudioMetrics(
            audio_level_db=audio_level_db,
            audio_rms=audio_rms or 0.0,
            timestamp=time.time(),
        )
        result = audio_analyzer.analyze(session_id, metrics)
        return {
            "audio_anomaly": result.audio_anomaly,
            "audio_anomaly_type": result.anomaly_type,
            "audio_level_db": result.audio_level_db,
            "audio_avg_level_db": result.avg_level_db,
            "audio_spike_count": result.spike_count,
            "audio_severity": result.severity,
        }
    except Exception as e:
        logger.warning("Audio analysis failed (soft-fail): %s", e)
        return empty


# ─────────────────────────────────────────────────────────────────────────────
# Response builder
# ─────────────────────────────────────────────────────────────────────────────
def _build_response(
    *,
    face_count: int,
    face_visible: bool,
    identity_score: float,
    identity_match: bool,
    threshold: float,
    reason: Optional[str],
    face_quality: Optional[FaceQualityResponse],
    detections: Dict[str, DetectionResult],
    audio_data: dict,
) -> AnalyzeResponse:
    """AnalyzeResponse'u tek noktadan üret — DRY.

    Tüm return point'ler bu helper'dan geçer.
    """
    # Nesne tespiti alanları
    phone = detections.get("phone", DetectionResult())
    tablet = detections.get("tablet", DetectionResult())
    laptop = detections.get("laptop", DetectionResult())
    headphones = detections.get("headphones", DetectionResult())

    # Bounding box listesi
    all_boxes: List[DetectionBoxResponse] = []
    for cat, det in detections.items():
        for box in det.boxes:
            all_boxes.append(DetectionBoxResponse(
                category=box.category,
                confidence=box.confidence,
                x1=box.x1, y1=box.y1,
                x2=box.x2, y2=box.y2,
            ))

    return AnalyzeResponse(
        # Yüz
        face_count=face_count,
        face_visible=face_visible,
        identity_score=identity_score,
        identity_match=identity_match,
        threshold=threshold,
        reason=reason,
        face_quality=face_quality,
        # Nesneler
        phone_detected=phone.detected,
        phone_confidence=phone.max_confidence,
        tablet_detected=tablet.detected,
        tablet_confidence=tablet.max_confidence,
        laptop_detected=laptop.detected,
        laptop_confidence=laptop.max_confidence,
        headphones_detected=headphones.detected,
        headphones_confidence=headphones.max_confidence,
        detection_boxes=all_boxes,
        # Baş pozisyonu (gaze)
        gaze_looking_down=(
            face_quality is not None
            and "looking_down" in (face_quality.issues or [])
        ),
        gaze_looking_away=(
            face_quality is not None
            and "looking_away" in (face_quality.issues or [])
        ),
        # Ses
        **audio_data,
    )


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINTS
# ═══════════════════════════════════════════════════════════════════════════════


@app.get("/health", response_model=HealthResponse)
async def health():
    """Sağlık kontrolü — tüm modüllerin durumunu döndürür."""
    return HealthResponse(
        status="ok",
        model_loaded=engine is not None and engine.is_ready,
        model_name="buffalo_l",
        verify_threshold=VERIFY_THRESHOLD,
        object_detector_ready=(
            object_detector is not None and object_detector.is_ready
        ),
        audio_analyzer_ready=audio_analyzer is not None,
        embedding_cache_size=(
            engine.cache_stats["cache_size"] if engine else 0
        ),
    )


@app.post(
    "/enroll",
    response_model=EnrollResponse,
    responses={
        400: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
)
async def enroll(req: EnrollRequest):
    """Yüz kayıt — 512-d embedding çıkarır."""
    eng = _ensure_ready()
    try:
        embedding = eng.extract_embedding(req.image_base64)
    except FaceNotFoundError:
        raise HTTPException(status_code=422, detail="Görüntüde yüz tespit edilemedi.")
    except MultipleFacesError as e:
        raise HTTPException(
            status_code=422,
            detail=f"Birden fazla yüz tespit edildi ({e.count}). Tek yüz olmalı.",
        )
    except FaceEngineError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return EnrollResponse(
        embedding=embedding.tolist(),
        embedding_dim=int(embedding.shape[0]),
    )


@app.post(
    "/verify",
    response_model=VerifyResponse,
    responses={
        400: {"model": ErrorResponse},
        422: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
)
async def verify(req: VerifyRequest):
    """İki foto karşılaştırması — cosine similarity."""
    eng = _ensure_ready()
    try:
        score = eng.verify(req.reference_image_base64, req.live_image_base64)
    except FaceNotFoundError as e:
        raise HTTPException(status_code=422, detail=f"Yüz tespit edilemedi ({e.side}).")
    except MultipleFacesError as e:
        raise HTTPException(
            status_code=422,
            detail=f"{e.side} görüntüde birden fazla yüz ({e.count}).",
        )
    except FaceEngineError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return VerifyResponse(
        match=bool(score >= VERIFY_THRESHOLD),
        score=float(score),
        threshold=VERIFY_THRESHOLD,
    )


# ═══════════════════════════════════════════════════════════════════════════════
# /analyze — Geliştirilmiş Continuous Proctoring
# ═══════════════════════════════════════════════════════════════════════════════


@app.post(
    "/analyze",
    response_model=AnalyzeResponse,
    responses={
        400: {"model": ErrorResponse},
        503: {"model": ErrorResponse},
    },
    summary="Sınav snapshot analizi (yüz + nesneler + ses)",
    description=(
        "Webcam frame'ini kayıtlı yüzle karşılaştırır, telefon/tablet/"
        "laptop/kulaklık tarar, ses seviyesini analiz eder. Kısmi "
        "görünen nesneleri de yakalar (düşük threshold + TTA)."
    ),
)
async def analyze(req: AnalyzeRequest):
    """Geliştirilmiş continuous proctoring.

    Yenilikler:
      - Referans embedding cache — tekrar hesaplanmaz
      - detect_all_faces() — exception yerine face listesi
      - Yüz kalite skoru
      - Laptop tespiti
      - Ses analizi
      - Bounding box bilgisi
    """
    eng = _ensure_ready()
    threshold = req.threshold

    # ─── 0) Paralel olarak: nesne tespiti + ses analizi ───
    # Bunlar yüz kontrolünden bağımsız, soft-fail
    detections = _try_detect_objects(req.live_image_base64)
    audio_data = _try_analyze_audio(
        req.session_id, req.audio_level_db, req.audio_rms
    )

    # ─── 1) Live image — detect_all_faces() ile tüm yüzleri bul ───
    try:
        live_img = _decode_base64_image(req.live_image_base64)
    except FaceEngineError as e:
        raise HTTPException(status_code=400, detail=str(e))

    live_faces: List[FaceInfo] = eng.detect_all_faces(live_img)
    face_count = len(live_faces)

    # ── Yüz yok ──
    if face_count == 0:
        logger.info(
            "Snapshot: yüz yok | nesneler=%s | ses=%s",
            {k: v.detected for k, v in detections.items()},
            audio_data.get("audio_anomaly_type"),
        )
        return _build_response(
            face_count=0,
            face_visible=False,
            identity_score=0.0,
            identity_match=False,
            threshold=threshold,
            reason="no_face_in_live",
            face_quality=None,
            detections=detections,
            audio_data=audio_data,
        )

    # ── Birden fazla yüz ──
    if face_count > 1:
        # En büyük yüzü (öğrenci) bul ve onun kalitesini döndür
        main_face = max(live_faces, key=lambda f: f.quality.face_size_ratio)
        fq = FaceQualityResponse(
            blur_score=main_face.quality.blur_score,
            brightness=main_face.quality.brightness,
            face_size_ratio=main_face.quality.face_size_ratio,
            is_acceptable=main_face.quality.is_acceptable,
            issues=main_face.quality.issues or [],
        )
        logger.info(
            "Snapshot: çoklu yüz (count=%d) | nesneler=%s",
            face_count,
            {k: v.detected for k, v in detections.items()},
        )

        # Yine de referansla eşleştirmeyi dene (en büyük yüz)
        try:
            ref_embedding = eng.extract_embedding_cached(req.reference_image_base64)
            score = float(np.dot(ref_embedding, main_face.embedding))
        except (FaceEngineError, Exception):
            score = 0.0

        return _build_response(
            face_count=face_count,
            face_visible=True,
            identity_score=score,
            identity_match=score >= threshold,
            threshold=threshold,
            reason="multi_face_in_live",
            face_quality=fq,
            detections=detections,
            audio_data=audio_data,
        )

    # ── Tek yüz — normal durum ──
    live_face = live_faces[0]
    fq = FaceQualityResponse(
        blur_score=live_face.quality.blur_score,
        brightness=live_face.quality.brightness,
        face_size_ratio=live_face.quality.face_size_ratio,
        is_acceptable=live_face.quality.is_acceptable,
        issues=live_face.quality.issues or [],
    )

    # ─── 2) Referans embedding (CACHE'Lİ) ───
    try:
        ref_embedding = eng.extract_embedding_cached(req.reference_image_base64)
    except FaceNotFoundError:
        logger.warning("Referans fotoda yüz yok — enrollment kalite sorunu")
        return _build_response(
            face_count=1,
            face_visible=True,
            identity_score=0.0,
            identity_match=False,
            threshold=threshold,
            reason="no_face_in_reference",
            face_quality=fq,
            detections=detections,
            audio_data=audio_data,
        )
    except MultipleFacesError:
        logger.warning("Referans fotoda birden fazla yüz — enrollment kalite sorunu")
        return _build_response(
            face_count=1,
            face_visible=True,
            identity_score=0.0,
            identity_match=False,
            threshold=threshold,
            reason="multi_face_in_reference",
            face_quality=fq,
            detections=detections,
            audio_data=audio_data,
        )
    except FaceEngineError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # ─── 3) Cosine similarity ───
    score = float(np.dot(ref_embedding, live_face.embedding))

    logger.info(
        "Snapshot: yüz=1 score=%.3f match=%s quality=%s | nesneler=%s | ses=%s",
        score,
        score >= threshold,
        "OK" if fq.is_acceptable else fq.issues,
        {k: v.detected for k, v in detections.items()},
        audio_data.get("audio_anomaly_type"),
    )

    return _build_response(
        face_count=1,
        face_visible=True,
        identity_score=score,
        identity_match=score >= threshold,
        threshold=threshold,
        reason="ok",
        face_quality=fq,
        detections=detections,
        audio_data=audio_data,
    )


# ═══════════════════════════════════════════════════════════════════════════════
# Session cleanup endpoint
# ═══════════════════════════════════════════════════════════════════════════════


@app.delete("/session/{session_id}")
async def cleanup_session(session_id: int):
    """Oturum bittiğinde ses geçmişini temizle — bellek sızıntısını önle.

    Java backend ProctoringService.finishSession() içinden çağırır.
    """
    if audio_analyzer:
        audio_analyzer.clear_session(session_id)
    return {"status": "OK", "session_id": session_id}