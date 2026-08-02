# GSS Face Recognition Service

Python FastAPI mikroservisi. **InsightFace + Buffalo_L** modeli ile yüz embedding çıkarır ve iki foto arasındaki benzerliği (cosine similarity) hesaplar.

Spring backend tarafından server-to-server çağrılır (port 8000). Hafta 2'deki STUB `FaceVerificationService`'in yerini bu servis alacak — Hafta 3'ün 2. adımında Spring tarafı bu servise bağlanacak.

---

## 1. Klasör yapısı

```
gss-face-service/
├── app/
│   ├── __init__.py
│   ├── main.py           # FastAPI uygulaması, endpoint'ler
│   ├── face_engine.py    # InsightFace wrapper
│   └── schemas.py        # Pydantic istek/cevap modelleri
├── requirements.txt
├── .gitignore
└── README.md
```

---

## 2. Kurulum (Windows PowerShell)

### 2.1 Klasörü oluştur ve içine gir

```powershell
cd C:\Users\ASUS\Desktop
# zip'i buraya açtıysan klasör zaten hazır
cd gss-face-service
```

### 2.2 Sanal ortam oluştur (Python 3.11)

```powershell
py -3.11 -m venv .venv
```

### 2.3 Venv'i aktive et

```powershell
.\.venv\Scripts\Activate.ps1
```

> **Hata: "running scripts is disabled on this system"** alırsan, PowerShell'de tek seferlik şu komutu çalıştır ve yeniden aktive et:
>
> ```powershell
> Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
> ```

Aktif olduğunda prompt başında `(.venv)` görünür:
```
(.venv) PS C:\Users\ASUS\Desktop\gss-face-service>
```

### 2.4 Bağımlılıkları kur

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```

> **Bu adım 2-5 dakika sürebilir.** `insightface` derlenirken `numpy`/`cython` adımları biraz yavaştır. Eğer "Microsoft Visual C++ 14.0 is required" hatası alırsan, [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) yükle (C++ workload). Genelde pre-built wheel kullanıldığı için gerek olmaz.

---

## 3. Servisi çalıştır

```powershell
# Venv aktifken:
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**İlk çalıştırmada** model dosyaları indirilir (~250MB, `C:\Users\ASUS\.insightface\models\buffalo_l\`). Log'da şunu görmelisin:

```
[INFO] gss-face: InsightFace modeli yükleniyor (Buffalo_L)...
[INFO] gss-face: İlk çalıştırmada model dosyaları ~250MB indirilir, lütfen bekleyin.
... (indirme ilerlemesi)
[INFO] gss-face: Model hazır. Servis dinliyor.
INFO:     Uvicorn running on http://0.0.0.0:8000
```

Sonraki çalıştırmalar saniyeler içinde hazır olur (modeller cache'lenmiş).

**Swagger UI:** Tarayıcıdan http://localhost:8000/docs → interaktif API dokümantasyonu, oradan da test edebilirsin.

---

## 4. Smoke testler (PowerShell)

> **Önemli:** Test için **gerçek bir yüz fotoğrafı** lazım. Webcam'inden bir selfie çekip `test.jpg` olarak proje klasörüne kaydet (veya zaten bilgisayarında olan bir foto).

### 4.1 Health check

```powershell
Invoke-RestMethod -Uri "http://localhost:8000/health"
```

**Beklenen:**
```
status          : ok
model_loaded    : True
model_name      : buffalo_l
verify_threshold: 0.5
```

### 4.2 Enroll (foto → embedding)

```powershell
# test.jpg dosyasını base64'e çevir
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes(".\test.jpg"))

$body = @{ image_base64 = $b64 } | ConvertTo-Json

$r = Invoke-RestMethod -Uri "http://localhost:8000/enroll" `
    -Method Post -Body $body -ContentType "application/json"

$r.embedding_dim         # 512 olmalı
$r.embedding[0..4]       # ilk 5 değer (örn: 0.0421, -0.0173, ...)
```

**Beklenen:** `embedding_dim = 512`, `embedding` 512 float'lık dizi.

**Hata senaryoları (test etmek istersen):**
- Yüzsüz bir foto (manzara) → 422 "Görüntüde yüz tespit edilemedi"
- 2 kişilik grup foto → 422 "birden fazla yüz tespit edildi"
- Bozuk base64 → 400

### 4.3 Verify (aynı foto ile — match yüksek olmalı)

```powershell
$body2 = @{
    reference_image_base64 = $b64
    live_image_base64      = $b64
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:8000/verify" `
    -Method Post -Body $body2 -ContentType "application/json"
```

**Beklenen:**
```
match    : True
score    : ~1.0
threshold: 0.5
```

### 4.4 Verify (farklı kişi ile — match düşük olmalı)

İkinci bir kişinin fotosu (`test2.jpg`) ile:

```powershell
$b64_other = [Convert]::ToBase64String([IO.File]::ReadAllBytes(".\test2.jpg"))

$body3 = @{
    reference_image_base64 = $b64
    live_image_base64      = $b64_other
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:8000/verify" `
    -Method Post -Body $body3 -ContentType "application/json"
```

**Beklenen:** `match: False`, `score` muhtemelen 0.0-0.3 arası.

---

## 5. Servisi durdur

```powershell
# uvicorn'un çalıştığı terminalde:
Ctrl+C
```

Venv'den çık:
```powershell
deactivate
```

---

## 6. Notlar / sunum vurguları

- **Buffalo_L modeli:** RetinaFace (yüz tespiti) + ArcFace (yüz tanıma). ArcFace IJB-C benchmark'ında %96+ TAR@FAR=1e-4 başarısı veren modern bir mimari.
- **Embedding 512-d, L2-normalized:** Cosine similarity için sadece dot product yeterli (daha hızlı, daha az kod).
- **Eşik 0.50:** Buffalo_L için dengeli bir başlangıç. Sunumda canlı demo yaparken aynı kişi için ~0.7-0.9, farklı kişi için ~0.1-0.3 göstermek etkili olur.
- **Tek yüz politikası:** `/enroll` ve `/verify` "tek yüz" şartı koyar — kimlik doğrulamasında sınav öğrencisinden başkasının da kadrajda olması zaten bir proctoring uyarısıdır. Çoklu yüzde 422 dönmek doğru semantik.
- **Mikroservis ayrımı (sunum):** Spring monolith ML kütüphanesi yüklemiyor — ayrı Python servisi ile sorumluluklar ayrılmış. Spring tarafı stub'tan gerçek servise geçerken **sadece bir servis dosyası** değişir (Adapter Pattern).
- **CPU-only:** `providers=["CPUExecutionProvider"]`. GPU varsa `onnxruntime-gpu` ve `CUDAExecutionProvider` ile 5-10x hızlanır ama bitirme için gerek yok.

---

## 7. Sonraki adım (Hafta 3 — Adım 2)

Bu servis çalıştığını doğruladıktan sonra Spring tarafına geçeceğiz:

- `service/FaceVerificationService.java` — STUB bloğu kaldırılıp bu servise HTTP çağrısı yapılacak.
- `controller/ProctoringController.java` — değişmeyecek (Adapter Pattern!).
- `application.properties` — `face.service.url=http://localhost:8000` eklenecek.
- Yeni: `client/FaceServiceClient.java` — WebClient adapter.

Hazır olduğunda mevcut `FaceVerificationService.java`, `ProctoringController.java`, ve `application.properties` dosyalarını gönder.
