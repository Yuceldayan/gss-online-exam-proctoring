package com.yucel.gss_api.proctoring;

import java.util.Map;

/**
 * Server-side severity belirleyicisi.
 *
 * GÜVENLİK GEREKÇESİ:
 *  Client'ın gönderdiği severity değerine GÜVENME. Kötü niyetli bir öğrenci
 *  DevTools'tan istediği event'e severity=0 yollayarak risk skorunu sıfırlamaya
 *  çalışabilir. Bu sınıf, event_type'a göre ağırlığı sunucuda belirler.
 *
 * AĞIRLIKLAR (ayarlanabilir — sunum için bu değerlerle başla):
 *  - 0    : sadece log, risk skoruna katkı yok (WINDOW_FOCUS gibi)
 *  - 3-5  : düşük şüpheli, normal davranışın sınırında (sağ tık, sekme blur)
 *  - 10-15: orta şüpheli (sekme gizleme, copy/cut, fullscreen çıkışı)
 *  - 20-30: yüksek şüpheli (paste, fullscreen geri dönememe, yüz kaybolması, kulaklık)
 *  - 40-50: çok yüksek (çoklu yüz, telefon, tablet, kimlik uyuşmazlığı, fullscreen terminate)
 *
 * Risk eşikleri (öğretmen panelinde gösterilirken):
 *  - 0-50    : NORMAL
 *  - 50-100  : ŞÜPHELİ
 *  - 100+    : YÜKSEK RİSK
 *  - 150+    : KOPYA İHTİMALİ (manuel inceleme gerekir)
 *
 * Faz 2 (Mayıs 2026) severity tasarım kararları:
 *
 *  HEADPHONES_DETECTED = 20 (yüksek tier'ın altında, BİLİNÇLİ olarak telefon
 *  ve tablet'ten düşük). Gerekçe: Kulaklık tek başına suç değildir —
 *  işitme cihazı olabilir, konsantrasyon için white noise için kullanılabilir.
 *  Akademik adillik prensibi: şüpheli ≠ suçlu. Kanıt toplanır, görünür olur,
 *  ama tek başına terminate veya "kopya likely" seviyesine itmiyoruz.
 *
 *  TABLET_DETECTED = 40 (telefon ile aynı). Gerekçe: Tablet sınav cihazı
 *  değildir (öğrenci PC/laptop'tan giriyor). Kameraya görünmesi → kopya
 *  amacıyla bakılıyor olma ihtimali yüksek.
 */
public final class ProctoringSeverity {

    public static final Map<String, Integer> DEFAULT_SEVERITY = Map.ofEntries(
            // ─── Düşük: rutin, dikkat dağıtıcı ama her zaman kasıtlı değil ───
            Map.entry(ProctoringEventType.WINDOW_FOCUS,                 0),  // sadece log
            Map.entry(ProctoringEventType.RIGHT_CLICK_ATTEMPT,          3),
            Map.entry(ProctoringEventType.WINDOW_BLUR,                  5),
            Map.entry(ProctoringEventType.KEYBOARD_SHORTCUT_BLOCKED,    5),

            // ─── Orta: dikkat çekici, ardışık olursa şüpheli ───
            Map.entry(ProctoringEventType.PAGE_HIDDEN,                 10),
            Map.entry(ProctoringEventType.COPY_ATTEMPT,                10),
            Map.entry(ProctoringEventType.AUDIO_SPIKE,                 10),
            Map.entry(ProctoringEventType.CUT_ATTEMPT,                 15),
            Map.entry(ProctoringEventType.FULLSCREEN_EXIT,             15),

            // ─── Yüksek: kasıtlı şüpheli davranış ───
            Map.entry(ProctoringEventType.PASTE_ATTEMPT,               20),
            Map.entry(ProctoringEventType.FULLSCREEN_REENTER_FAILED,   20),
            Map.entry(ProctoringEventType.FACE_MISSING,                20),
            Map.entry(ProctoringEventType.HEADPHONES_DETECTED,         20),  // Faz 2

            // ─── Çok yüksek: büyük ihtimal kopya/proxy testçi ───
            Map.entry(ProctoringEventType.MULTI_FACE,                  40),
            Map.entry(ProctoringEventType.PHONE_DETECTED,              40),  // Hafta 6.1
            Map.entry(ProctoringEventType.TABLET_DETECTED,             40),  // Faz 2
            Map.entry(ProctoringEventType.IDENTITY_MISMATCH,           50),
            Map.entry(ProctoringEventType.FULLSCREEN_VIOLATION_TERMINATED, 50)
    );

    /**
     * Verilen event_type için sunucu tarafından belirlenmiş severity puanı.
     * Bilinmeyen event tipi için fallback 10 (orta düşük).
     */
    public static int forEvent(String eventType) {
        return DEFAULT_SEVERITY.getOrDefault(eventType, 10);
    }

    private ProctoringSeverity() {
        // utility class — instantiation engellendi
    }
}