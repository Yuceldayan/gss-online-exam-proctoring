"""YOLOv8 + OIV7 tabanlı nesne tespit motoru — Geliştirilmiş Versiyon.

Sınav gözetimi için optimize edilmiş nesne tespiti:
  - Telefon (kısmi görünürlükte bile algılanır)
  - Tablet
  - Laptop / Dizüstü bilgisayar
  - Kulaklık (over-ear + kulak içi ipuçları)

Temel iyileştirmeler:
  1. Nesne başına ayrı confidence threshold (küçük nesneler = düşük eşik)
  2. Test-Time Augmentation (TTA) — görüntüyü ters çevirip farklı
     ölçeklerde de tarayarak köşedeki / kısmi nesneleri yakalar
  3. Çoklu çözünürlük desteği (imgsz=640 + 1280 opsiyonel)
  4. Laptop sınıfı eklendi
  5. Bounding box bilgisi döndürülür (frontend'de gösterilebilir)
  6. Görüntü ön-işleme: parlaklık normalizasyonu, CLAHE

GÜNCELLEME (Mayıs 2026 — Faz 2 v2):
  - yolov8n-oiv7 → yolov8s-oiv7 önerisi (daha iyi doğruluk)
  - Per-category threshold sistemi
  - augment=True (TTA) varsayılan olarak açık
  - Laptop desteği (OIV7 sınıfı: "Laptop")
"""
import logging
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

from app.face_engine import _decode_base64_image

logger = logging.getLogger(__name__)


# ─────────────────────────────────────────────────────────────────────────────
# Hedef nesneler ve OIV7 sınıf isim adayları
# ─────────────────────────────────────────────────────────────────────────────
# Her kategoride birden fazla aday isim olabilir; model.names'ta ilk
# eşleşen kullanılır. OIV7 versiyonu güncellendikçe isimler değişebilir.
# ─────────────────────────────────────────────────────────────────────────────
TARGET_OBJECTS: Dict[str, List[str]] = {
    "phone":      ["mobile phone", "telephone", "cellular telephone"],
    "tablet":     ["tablet computer"],
    "laptop":     ["laptop", "computer laptop"],
    "headphones": ["headphones", "earphone"],
}


# ─────────────────────────────────────────────────────────────────────────────
# Nesne başına confidence eşikleri
# ─────────────────────────────────────────────────────────────────────────────
# Neden farklı eşikler?
#   - Telefon: sınav ortamında bir el / masa altında kısmen görünebilir.
#     0.25 ile yarı görünen telefonlar bile yakalanır.
#   - Kulaklık: kulak içi kulaklıklar çok küçük, OIV7 bunları düşük
#     confidence ile tespit eder. 0.20 ile AirPods boyutunda nesneler
#     bile algılanır. False positive riski var ama sınav güvenliği
#     öncelikli.
#   - Tablet: genelde büyük ve belirgin, 0.35 yeterli.
#   - Laptop: ekranı açıksa büyük, kapalıysa ince. 0.30 dengeli.
# ─────────────────────────────────────────────────────────────────────────────
DEFAULT_THRESHOLDS: Dict[str, float] = {
    "phone":      0.15,      # 0.25 → 0.15: yarı görünen telefon bile yakalansın
    "tablet":     0.25,      # 0.35 → 0.25: tablet kenardan görünse bile
    "laptop":     0.20,      # 0.30 → 0.20: kapalı laptop ince görünür
    "headphones": 0.12,      # 0.20 → 0.12: kulak içi kulaklıklar çok düşük conf verir
}


@dataclass
class DetectionBox:
    """Tek bir tespit edilen nesnenin bilgileri."""
    category: str          # "phone", "tablet", "laptop", "headphones"
    confidence: float      # 0.0 - 1.0
    x1: float              # bounding box sol üst x (normalize 0-1)
    y1: float              # bounding box sol üst y (normalize 0-1)
    x2: float              # bounding box sağ alt x (normalize 0-1)
    y2: float              # bounding box sağ alt y (normalize 0-1)
    area_ratio: float      # box alanı / görüntü alanı (0-1)


@dataclass
class DetectionResult:
    """Bir kategorinin toplam tespit sonucu."""
    detected: bool = False
    max_confidence: float = 0.0
    count: int = 0                              # aynı kategoriden kaç nesne
    boxes: List[DetectionBox] = field(default_factory=list)


class ObjectDetectorError(Exception):
    """Nesne tespit motoru genel hata."""


class ObjectDetector:
    """YOLOv8 (OIV7 pretrained) geliştirilmiş nesne tespit motoru.

    Telefon, tablet, laptop ve kulaklık tespit eder.
    Kısmi görünürlükte bile algılama yapabilmek için:
      - Nesne başına ayrı confidence threshold
      - Test-Time Augmentation (augment=True)
      - Opsiyonel çoklu çözünürlük (640 + 1280)
      - Görüntü ön-işleme (CLAHE ile kontrast iyileştirme)
    """

    def __init__(
        self,
        model_name: str = "yolov8s-oiv7.pt",
        thresholds: Optional[Dict[str, float]] = None,
        enable_tta: bool = True,
        enable_multi_scale: bool = False,
        enable_preprocessing: bool = True,
    ):
        """
        Args:
            model_name: Ultralytics model dosya adı.
                yolov8s-oiv7.pt → daha iyi doğruluk, biraz yavaş (~50ms/frame)
                yolov8n-oiv7.pt → daha hızlı ama düşük doğruluk
            thresholds: Nesne başına confidence eşikleri.
                Verilmezse DEFAULT_THRESHOLDS kullanılır.
            enable_tta: Test-Time Augmentation — görüntüyü ters çevirip
                farklı ölçeklerde de tarar. ~2x yavaş ama kısmi nesneleri
                çok daha iyi yakalar.
            enable_multi_scale: True ise hem 640 hem 1280 çözünürlükte
                tarar ve birleştirir. Çok yavaş (~4x) ama en yüksek
                doğruluk. Sadece kritik durumlarda açılmalı.
            enable_preprocessing: CLAHE kontrast iyileştirme. Karanlık
                ortamlarda tespit oranını artırır.
        """
        self.model_name = model_name
        self.thresholds = thresholds or dict(DEFAULT_THRESHOLDS)
        self.enable_tta = enable_tta
        self.enable_multi_scale = enable_multi_scale
        self.enable_preprocessing = enable_preprocessing
        self._model = None
        self._target_class_ids: Dict[str, int] = {}

    def prepare(self) -> None:
        """Modeli yükle ve hedef sınıf ID'lerini çöz."""
        from ultralytics import YOLO

        logger.info("YOLOv8 OIV7 modeli yükleniyor (%s)...", self.model_name)
        self._model = YOLO(self.model_name)

        names_map = self._model.names
        logger.info("Model %d sınıf içeriyor.", len(names_map))

        for category, candidates in TARGET_OBJECTS.items():
            found_id = None
            cand_lc = [c.lower() for c in candidates]
            for class_id, class_name in names_map.items():
                if class_name.lower() in cand_lc:
                    found_id = int(class_id)
                    break
            if found_id is None:
                logger.warning(
                    "OIV7 modelinde '%s' için sınıf bulunamadı (aranan: %s)",
                    category, candidates,
                )
                continue
            self._target_class_ids[category] = found_id
            logger.info(
                "  %-12s → class_id=%-3d (%s) threshold=%.2f",
                category, found_id, names_map[found_id],
                self.thresholds.get(category, 0.25),
            )

        if not self._target_class_ids:
            raise ObjectDetectorError(
                "Hedef sınıfların hiçbiri OIV7 modelinde bulunamadı."
            )

        logger.info(
            "ObjectDetector hazır. TTA=%s, MultiScale=%s, Preprocessing=%s",
            self.enable_tta, self.enable_multi_scale, self.enable_preprocessing,
        )

    @property
    def is_ready(self) -> bool:
        return self._model is not None and bool(self._target_class_ids)

    # ─────────────────────────────────────────────────────────────────────
    # Görüntü ön-işleme
    # ─────────────────────────────────────────────────────────────────────
    def _preprocess_image(self, img: np.ndarray) -> np.ndarray:
        """CLAHE ile kontrast iyileştirme — karanlık ortamlarda tespiti artırır.

        CLAHE (Contrast Limited Adaptive Histogram Equalization):
        - Yerel kontrast artırır, karanlık bölgelerdeki nesneleri belirginleştirir
        - Aşırı parlak bölgeleri bastırır
        - clipLimit=2.0 ile doğal görünüm korunur
        """
        if not self.enable_preprocessing:
            return img

        # Parlaklık kontrolü — sadece karanlık görüntülere uygula
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        mean_brightness = np.mean(gray)

        if mean_brightness < 100:
            # Karanlık görüntü — CLAHE uygula
            lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
            l_channel, a_channel, b_channel = cv2.split(lab)

            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            l_channel = clahe.apply(l_channel)

            lab = cv2.merge([l_channel, a_channel, b_channel])
            img = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)
            logger.debug(
                "CLAHE uygulandı (mean_brightness=%.0f)", mean_brightness
            )

        return img

    # ─────────────────────────────────────────────────────────────────────
    # Tek çözünürlükte YOLO inference
    # ─────────────────────────────────────────────────────────────────────
    def _run_inference(
        self, img: np.ndarray, imgsz: int = 640
    ) -> List[Tuple[int, float, List[float]]]:
        """Tek bir çözünürlükte inference çalıştır.

        Returns:
            List of (class_id, confidence, [x1, y1, x2, y2]) tuples.
            Koordinatlar piksel cinsinden (normalize DEĞİL).
        """
        # En düşük threshold'u global conf olarak kullan —
        # YOLO'nun kendi NMS'i bunu kullanır, sonra biz per-category filtre yaparız.
        min_conf = min(self.thresholds.values(), default=0.20)

        target_ids = list(self._target_class_ids.values())
        results = self._model.predict(
            img,
            classes=target_ids,
            conf=min_conf,
            imgsz=imgsz,
            augment=self.enable_tta,
            verbose=False,
        )

        detections = []
        if results and results[0].boxes is not None and len(results[0].boxes) > 0:
            boxes = results[0].boxes
            cls_arr = boxes.cls.cpu().numpy().astype(int)
            conf_arr = boxes.conf.cpu().numpy()
            xyxy_arr = boxes.xyxy.cpu().numpy()

            for cid, cnf, xyxy in zip(cls_arr, conf_arr, xyxy_arr):
                detections.append((int(cid), float(cnf), xyxy.tolist()))

        return detections

    # ─────────────────────────────────────────────────────────────────────
    # Ana tespit metodu
    # ─────────────────────────────────────────────────────────────────────
    def detect_objects(
        self, image_base64: str
    ) -> Dict[str, DetectionResult]:
        """Görüntüde tüm hedef nesneleri tespit et.

        Kısmi görünürlükte bile algılama yapar:
          - Düşük confidence threshold ile küçük / yarı görünen nesneler
          - TTA ile farklı açılardan tarama
          - CLAHE ile karanlık ortam desteği
          - Opsiyonel multi-scale (640 + 1280)

        Args:
            image_base64: JPEG/PNG base64 (data URL prefix opsiyonel).

        Returns:
            {
                "phone":      DetectionResult(detected, max_confidence, count, boxes),
                "tablet":     DetectionResult(...),
                "laptop":     DetectionResult(...),
                "headphones": DetectionResult(...),
            }
        """
        if self._model is None:
            raise ObjectDetectorError("Model hazır değil; önce prepare() çağrılmalı.")

        img = _decode_base64_image(image_base64)
        img_h, img_w = img.shape[:2]

        # Ön-işleme
        processed = self._preprocess_image(img)

        # class_id → category ters eşleme
        id_to_category = {cid: cat for cat, cid in self._target_class_ids.items()}

        # Sonuç container'ı
        results: Dict[str, DetectionResult] = {
            cat: DetectionResult() for cat in self._target_class_ids
        }

        # ── Inference: yüksek çözünürlük (1280) ──
        # Webcam 1280x720 gönderdiği için 640'a küçültmek detay kaybettirir.
        # 1280'de taramak küçük nesneleri (telefon köşesi, kulak içi kulaklık) yakalar.
        all_detections = self._run_inference(processed, imgsz=1280)

        # ── Opsiyonel: düşük çözünürlük (640) ──
        # Büyük nesneler bazen düşük çözünürlükte daha iyi tespit edilir.
        if self.enable_multi_scale:
            low_res = self._run_inference(processed, imgsz=640)
            all_detections.extend(low_res)

        # ── Sonuçları per-category threshold ile filtrele ──
        for cid, cnf, xyxy in all_detections:
            category = id_to_category.get(cid)
            if category is None:
                continue

            # Per-category threshold kontrolü
            cat_threshold = self.thresholds.get(category, 0.25)
            if cnf < cat_threshold:
                continue

            # Normalize bounding box (0-1 aralığı)
            x1_n = xyxy[0] / img_w
            y1_n = xyxy[1] / img_h
            x2_n = xyxy[2] / img_w
            y2_n = xyxy[3] / img_h
            area_ratio = (x2_n - x1_n) * (y2_n - y1_n)

            box = DetectionBox(
                category=category,
                confidence=cnf,
                x1=x1_n, y1=y1_n,
                x2=x2_n, y2=y2_n,
                area_ratio=area_ratio,
            )

            result = results[category]
            result.detected = True
            result.count += 1
            result.boxes.append(box)
            if cnf > result.max_confidence:
                result.max_confidence = cnf

        # ── Loglama ──
        detected_summary = {
            cat: f"count={r.count}, conf={r.max_confidence:.2f}"
            for cat, r in results.items() if r.detected
        }
        if detected_summary:
            logger.info("Nesneler tespit edildi: %s", detected_summary)
        else:
            logger.debug("Hiçbir hedef nesne tespit edilmedi.")

        return results

    # ─────────────────────────────────────────────────────────────────────
    # Legacy API uyumluluğu
    # ─────────────────────────────────────────────────────────────────────
    def detect_objects_legacy(
        self, image_base64: str
    ) -> Dict[str, Tuple[bool, float]]:
        """Eski API formatı — geriye uyumluluk.

        Returns:
            {"phone": (True, 0.87), "tablet": (False, 0.0), ...}
        """
        full_results = self.detect_objects(image_base64)
        return {
            cat: (r.detected, r.max_confidence)
            for cat, r in full_results.items()
        }

    def detect_phone(self, image_base64: str) -> Tuple[bool, float]:
        """Eski API; yeni kodda detect_objects() kullanın."""
        legacy = self.detect_objects_legacy(image_base64)
        return legacy.get("phone", (False, 0.0))