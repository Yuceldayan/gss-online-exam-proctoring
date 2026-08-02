"""InsightFace tabanlı yüz tanıma motoru — Geliştirilmiş Versiyon.

Buffalo_L modeli (RetinaFace detection + ArcFace recognition).
Embedding 512-d, L2-normalized → cosine similarity = dot product.

İyileştirmeler (Faz 2 v2):
  1. detect_all_faces() — kaç yüz olursa olsun hepsini döndürür
  2. Yüz kalite skoru (bulanıklık, parlaklık, yüz boyutu)
  3. Referans embedding LRU cache — aynı referans tekrar hesaplanmaz
  4. Ayarlanabilir det_size — düşük çözünürlüklü webcam desteği
  5. Yüz açısı tahmini (pose estimation) — profil yüz uyarısı
"""
import base64
import hashlib
import logging
from collections import OrderedDict
from dataclasses import dataclass
from typing import List, Optional, Tuple

import cv2
import numpy as np
from insightface.app import FaceAnalysis

logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────────────────────
# Embedding cache boyutu — aynı referans fotoğrafı tekrar hesaplanmaz.
# Sınav ortamında genelde 1 aktif öğrenci = 1 referans olur.
# 100 entry bile ~25KB RAM (512-d float32 per entry).
# ─────────────────────────────────────────────────────────────────────────────
EMBEDDING_CACHE_SIZE = 100


class FaceEngineError(Exception):
    """Yüz motoruna ait genel hata."""


class FaceNotFoundError(FaceEngineError):
    """Görüntüde yüz tespit edilemedi."""

    def __init__(self, side: str = "image"):
        super().__init__(f"No face detected in {side}")
        self.side = side


class MultipleFacesError(FaceEngineError):
    """Görüntüde birden fazla yüz tespit edildi."""

    def __init__(self, count: int, side: str = "image"):
        super().__init__(f"Multiple faces ({count}) in {side}")
        self.count = count
        self.side = side


@dataclass
class FaceQuality:
    """Yüz kalite metrikleri — sınav gözetiminde güvenilirlik göstergesi.

    Attributes:
        blur_score: Laplacian variance (düşük = bulanık).
            < 50  → çok bulanık (kamera hareket ediyor veya odak dışı)
            50-100 → kabul edilebilir
            > 100  → net
        brightness: Yüz bölgesinin ortalama parlaklığı (0-255).
            < 40   → çok karanlık
            40-200  → normal
            > 200   → aşırı parlak (backlight)
        face_size_ratio: Yüz alanı / görüntü alanı oranı (0-1).
            < 0.02  → yüz çok uzak (güvenilmez embedding)
            0.02-0.5 → normal
            > 0.5   → çok yakın (tam yüz görünmüyor olabilir)
        yaw: Yüz yatay dönüş açısı (derece, -90 ile +90).
            |yaw| > 30 → profil yüz, eşleştirme güvenilmezleşir
        pitch: Yüz dikey eğim açısı (derece).
        is_acceptable: Tüm metriklerin minimum eşikleri geçip geçmediği.
    """
    blur_score: float
    brightness: float
    face_size_ratio: float
    yaw: float = 0.0
    pitch: float = 0.0
    is_acceptable: bool = True
    issues: List[str] = None

    def __post_init__(self):
        if self.issues is None:
            self.issues = []
        # Kalite kontrolleri
        if self.blur_score < 50:
            self.issues.append("blurry")
            self.is_acceptable = False
        if self.brightness < 40:
            self.issues.append("too_dark")
            self.is_acceptable = False
        if self.brightness > 220:
            self.issues.append("too_bright")
        if self.face_size_ratio < 0.01:
            self.issues.append("face_too_small")
            self.is_acceptable = False
        if abs(self.yaw) > 45:
            self.issues.append("extreme_profile")
            self.is_acceptable = False

        # ── Gaze / Baş pozisyonu analizi (Faz 2 v3) ──
        # Telefon kamerada görünmese bile öğrenci aşağı bakıyorsa şüpheli.
        # InsightFace pitch: negatif = aşağı, pozitif = yukarı
        #   pitch < -20° → belirgin şekilde aşağı bakıyor (telefon/masa altı)
        #   |yaw| > 30°  → belirgin şekilde yana bakıyor (ikinci ekran)
        if self.pitch < -20:
            self.issues.append("looking_down")
        if abs(self.yaw) > 30 and abs(self.yaw) <= 45:
            self.issues.append("looking_away")


@dataclass
class FaceInfo:
    """Tespit edilen bir yüzün tüm bilgileri."""
    embedding: np.ndarray       # 512-d L2-normalized
    bbox: Tuple[int, int, int, int]  # (x1, y1, x2, y2) piksel
    quality: FaceQuality
    det_score: float            # RetinaFace detection confidence


def _decode_base64_image(b64: str) -> np.ndarray:
    """Base64 string'i (data URL prefix opsiyonel) OpenCV BGR ndarray'e çevirir."""
    if not b64 or not isinstance(b64, str):
        raise FaceEngineError("image_base64 boş ya da geçersiz.")
    s = b64.strip()
    if s.startswith("data:") and "," in s:
        s = s.split(",", 1)[1]
    try:
        raw = base64.b64decode(s, validate=False)
    except Exception as e:
        raise FaceEngineError(f"Base64 çözümleme hatası: {e}")
    if not raw:
        raise FaceEngineError("Base64 boş veri çözdü.")
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise FaceEngineError("Görüntü çözülemedi (geçerli JPEG/PNG bekleniyor).")
    return img


def _compute_b64_hash(b64: str) -> str:
    """Base64 string'in SHA-256 hash'ini döndür — cache key olarak kullanılır."""
    s = b64.strip()
    if s.startswith("data:") and "," in s:
        s = s.split(",", 1)[1]
    return hashlib.sha256(s[:2048].encode("ascii", errors="ignore")).hexdigest()[:16]


class _LRUCache:
    """Basit LRU cache — referans embedding'leri tekrar hesaplamamak için."""

    def __init__(self, capacity: int = EMBEDDING_CACHE_SIZE):
        self._cache: OrderedDict[str, np.ndarray] = OrderedDict()
        self._capacity = capacity

    def get(self, key: str) -> Optional[np.ndarray]:
        if key in self._cache:
            self._cache.move_to_end(key)
            return self._cache[key]
        return None

    def put(self, key: str, value: np.ndarray) -> None:
        if key in self._cache:
            self._cache.move_to_end(key)
        else:
            if len(self._cache) >= self._capacity:
                self._cache.popitem(last=False)
        self._cache[key] = value

    def size(self) -> int:
        return len(self._cache)


class FaceEngine:
    """InsightFace `FaceAnalysis` etrafında geliştirilmiş sarmalayıcı.

    Yeni özellikler:
      - detect_all_faces(): 0, 1, 2+ yüz durumlarının hepsini handle eder
      - Yüz kalite skoru (blur, brightness, size, pose)
      - Embedding cache (referans fotoğraflar tekrar hesaplanmaz)
      - Ayarlanabilir det_size
    """

    def __init__(
        self,
        model_name: str = "buffalo_l",
        det_size: Tuple[int, int] = (640, 640),
    ):
        self.model_name = model_name
        self.det_size = det_size
        self._app: Optional[FaceAnalysis] = None
        self._embedding_cache = _LRUCache(EMBEDDING_CACHE_SIZE)

    def prepare(self) -> None:
        """Model dosyalarını indir/yükle.

        GPU için providers=["CUDAExecutionProvider", "CPUExecutionProvider"]
        ve prepare(ctx_id=0, ...) kullanılır.
        """
        self._app = FaceAnalysis(
            name=self.model_name,
            providers=["CPUExecutionProvider"],
        )
        self._app.prepare(ctx_id=-1, det_size=self.det_size)
        logger.info(
            "FaceEngine hazır: model=%s, det_size=%s, cache_capacity=%d",
            self.model_name, self.det_size, EMBEDDING_CACHE_SIZE,
        )

    @property
    def is_ready(self) -> bool:
        return self._app is not None

    # ─────────────────────────────────────────────────────────────────────
    # Yüz kalite analizi
    # ─────────────────────────────────────────────────────────────────────
    def _compute_face_quality(
        self, img: np.ndarray, bbox: Tuple[int, int, int, int]
    ) -> FaceQuality:
        """Yüz bölgesinin kalite metriklerini hesapla."""
        x1, y1, x2, y2 = [int(v) for v in bbox]
        h, w = img.shape[:2]

        # Güvenli crop (sınır kontrolü)
        x1 = max(0, x1)
        y1 = max(0, y1)
        x2 = min(w, x2)
        y2 = min(h, y2)

        face_roi = img[y1:y2, x1:x2]
        if face_roi.size == 0:
            return FaceQuality(
                blur_score=0, brightness=0, face_size_ratio=0,
                is_acceptable=False, issues=["invalid_crop"]
            )

        # Bulanıklık — Laplacian variance
        gray_roi = cv2.cvtColor(face_roi, cv2.COLOR_BGR2GRAY)
        blur_score = float(cv2.Laplacian(gray_roi, cv2.CV_64F).var())

        # Parlaklık
        brightness = float(np.mean(gray_roi))

        # Yüz boyutu oranı
        face_area = (x2 - x1) * (y2 - y1)
        img_area = w * h
        face_size_ratio = face_area / img_area if img_area > 0 else 0

        return FaceQuality(
            blur_score=blur_score,
            brightness=brightness,
            face_size_ratio=face_size_ratio,
        )

    # ─────────────────────────────────────────────────────────────────────
    # Tüm yüzleri tespit et (analyze endpoint için)
    # ─────────────────────────────────────────────────────────────────────
    def detect_all_faces(self, img: np.ndarray) -> List[FaceInfo]:
        """Görüntüdeki TÜM yüzleri tespit et — exception fırlatma.

        /analyze endpoint'i için tasarlanmış: 0, 1, 2+ yüz durumlarının
        hepsini handle eder. MultipleFacesError yerine face listesi döner.

        Returns:
            FaceInfo listesi. Boş liste = yüz yok.
        """
        if self._app is None:
            raise FaceEngineError("Model hazır değil; önce prepare() çağrılmalı.")

        faces = self._app.get(img)
        result = []

        for face in faces:
            bbox = tuple(face.bbox.astype(int).tolist())
            quality = self._compute_face_quality(img, bbox)

            # Yüz açısı (pose) — InsightFace bunu sağlıyorsa
            yaw, pitch = 0.0, 0.0
            if hasattr(face, "pose") and face.pose is not None:
                try:
                    yaw = float(face.pose[1])    # horizontal rotation
                    pitch = float(face.pose[0])  # vertical tilt
                    quality.yaw = yaw
                    quality.pitch = pitch
                except (IndexError, TypeError):
                    pass

            result.append(FaceInfo(
                embedding=face.normed_embedding.astype(np.float32),
                bbox=bbox,
                quality=quality,
                det_score=float(face.det_score) if hasattr(face, "det_score") else 0.0,
            ))

        return result

    # ─────────────────────────────────────────────────────────────────────
    # Tek yüz tespit + embedding (verify ve enroll için)
    # ─────────────────────────────────────────────────────────────────────
    def _detect_single(self, img: np.ndarray, side: str = "image"):
        """Tek bir yüz bul; 0 veya >1 yüzde uygun hata fırlat."""
        if self._app is None:
            raise FaceEngineError("Model hazır değil; önce prepare() çağrılmalı.")
        faces = self._app.get(img)
        if len(faces) == 0:
            raise FaceNotFoundError(side=side)
        if len(faces) > 1:
            raise MultipleFacesError(count=len(faces), side=side)
        return faces[0]

    def extract_embedding(self, image_base64: str) -> np.ndarray:
        """Tek yüzlü bir fotodan 512-d L2-normalized embedding döndür."""
        img = _decode_base64_image(image_base64)
        face = self._detect_single(img)
        return face.normed_embedding.astype(np.float32)

    # ─────────────────────────────────────────────────────────────────────
    # Cache'li embedding çıkarma (referans fotoğraf için)
    # ─────────────────────────────────────────────────────────────────────
    def extract_embedding_cached(self, image_base64: str) -> np.ndarray:
        """Embedding'i cache'ten döndür; yoksa hesapla ve cache'le.

        Sınav boyunca referans fotoğraf değişmez — her snapshot'ta
        yeniden hesaplamak yerine cache'ten al.
        ~50ms tasarruf/istek × 720 istek/saat = 36 saniye/saat kazanç.
        """
        cache_key = _compute_b64_hash(image_base64)

        cached = self._embedding_cache.get(cache_key)
        if cached is not None:
            logger.debug("Embedding cache HIT (key=%s)", cache_key)
            return cached

        logger.debug("Embedding cache MISS (key=%s)", cache_key)
        embedding = self.extract_embedding(image_base64)
        self._embedding_cache.put(cache_key, embedding)
        return embedding

    # ─────────────────────────────────────────────────────────────────────
    # İki yüz karşılaştırma
    # ─────────────────────────────────────────────────────────────────────
    def verify(self, reference_b64: str, live_b64: str) -> float:
        """İki foto arasındaki cosine similarity skorunu döndür."""
        ref_img = _decode_base64_image(reference_b64)
        live_img = _decode_base64_image(live_b64)
        ref_face = self._detect_single(ref_img, side="reference")
        live_face = self._detect_single(live_img, side="live")
        return float(np.dot(ref_face.normed_embedding, live_face.normed_embedding))

    @property
    def cache_stats(self) -> dict:
        """Cache durumu — monitoring için."""
        return {"cache_size": self._embedding_cache.size()}