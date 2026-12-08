# G0 kapısı — sonuçlar (Faz 0)

> Tarih: 7 Aralık 2026 · Dal: `faz0` · Depo: `gokdiyar-studio/gokdiyar` (gizli)
> Kapı tanımı: onaylı plan §6, Faz 0 satırı. Bu belge her ölçümde güncellenir.

## Özet

| Kontrol | Hedef | Durum | Kanıt |
|---|---|---|---|
| Kurucunun görsel onayı | Örnek görseller onaylı | ✅ Geçti | v4 "canlı tablo" onaylandı (7 Ara 2026, "usta çok iyi oldu"); v5 animasyon: https://claude.ai/artifact/UhcMHGYw8WQdqPqnxdSAuQ · `content/art/art-bible.md` v1.0 |
| Sahne kurucunun telefonunda | Yüksek ≥ 60 fps / Orta ≥ 50 fps | ✅ Geçti | 8 Ara 2026, Galaxy S21 FE (Android 16, Impeller/Vulkan), TESTER yapısı (run 48042342517): tanı satırı **60 fps · 6,4 ms · high**; kademe ölçümü 170 kare: medyan raster 3,3 ms, p90 4,9 ms (orta kademe ölçeğinde). Önce tam çözünürlükte ~52 ms idi; plan §3 düzeltmeleri (bölge atlama + 0,6/0,8 çözünürlük) sonrası. |
| Düşük donanımlı cihaz (≈3 GB, Android 9–10) | Düşük ≥ 30 fps | ⏳ Bekliyor | Firebase Test Lab Robo testi; APK 22 MB, tarayıcı aracının 10 MB sınırı yüzünden yüklemeyi kurucu yapacak (aşağıda) |
| CI'dan imzalı APK telefonda kurulu | Kurulu ve açılıyor | ✅ Geçti (8 Ara 2026: TESTER APK kuruldu, gizlilik → şehir → kamp ekranı, Sabit Çekim sunucuya işlendi) | İmzalı APK'lar CI'da üretiliyor (CN=Gokdiyar, 16 KB hizalı: arm64-v8a, armeabi-v7a, x86_64 — run 47840772467); telefona kurulum bekliyor |
| Defter özellik testleri CI'da yeşil | Yeşil | ✅ Geçti | `server.yml` yeşil: 55 test (6 özellik testi × 200 çalıştırma + bağımsız inceleme düzeltmeleri) |
| Bağımsız ekonomi + kimlik incelemesi | Kritik bulgu yok | ✅ Geçti | Ekonomi incelemesi (wf_1da20ea2-cf1): 4 hata düzeltildi. Tüm dal incelemesi (wf_e05ca0ce-c2f): 9 bulgu düzeltildi (ör. CI 16 KB kontrolü etkisizdi, fps hesabı yanlıştı), 3 küçük bulgu Faz 1'e ertelendi. Son durum: sunucu 56/56, uygulama 21/21, APK run 47851765215 |

Durum: **G0 henüz kapanmadı** — iki ölçüm (kurucu telefonu, düşük donanımlı cihaz) bekleniyor. Teknik iş bitti.

**Kurucu kararı (7 Ara 2026):** telefon ve Test Lab ölçümleri bu tur için ertelendi ("ölçüme bu tur gerek yok"); Faz 1 başladı. Ölçümler 1B'nin ilk kurulabilir yapısıyla yapılacak.

**İlk telefon ölçümü (7 Ara 2026, Galaxy S21 FE, Android 16, Impeller/Vulkan, USB hata ayıklama):** sahne gölgelendiricisi tam çözünürlükte kare başına **~52 ms** (≈19 fps) → kademe doğru biçimde "low"a düştü. Ayrıca kademe ölçümü yükleme karelerini sayıyordu (düzeltildi). Plan §3 düzeltmeleri uygulandı: efektler kendi bölgeleri dışında atlanıyor, sahne orta kademede 0,6, yüksekte 0,8 çözünürlükte çiziliyor. Düzeltilmiş yapının ölçümü bekleniyor.

## Ayrıntılar

### Sunucu (Cloudflare Workers, ücretsiz plan)
- `/health`, kimlik doğrulamalı `POST /v1/sync` (Firebase ID token + App Check), `openapi.yaml`.
- Economy DO: çift taraflı defter, `transactionSync` içinde, eksi bakiye yok, idempotency (aynı anahtar + farklı içerik → 409), SHA-256 hash zinciri, BigInt toplama, devredilemez varlık koruması.
- Feeds DO: MET Norway (İstanbul, Bergen, Dubai), `If-Modified-Since`/`Expires`, hata durumunda 5 dk bekleme ve eski veriyi "stale" işaretiyle sunma. Gerçek veri denemesi: Bergen 49 saat → 13 yağmur, 4 açık gece, 1 rüzgâr.
- Testler: 56/56 (vitest, gerçek Workers çalışma zamanı).

### Uygulama (Flutter 3.50.2, CI'da)
- Canlı sahne gölgelendiricisi (`apps/gokdiyar/shaders/scene.frag`), saat geçişleri, kalite kademesi seçimi (ilk 4 sn ölçüm), gölgelendirici hatasında durağan resme düşüş, tanı satırı (fps · ms · kademe · Impeller/Skia).
- Testler: 21/21 (güneş konumu, kademe eşikleri, saat geçişleri, düşük kademeye düşüş, fps hesabı, canlı saat).
- Yerel Flutter kurulumu laptopun belleği yetmediği için iptal oldu → tüm Flutter işleri GitHub Actions'ta.

### Ölçüm nasıl yapılacak
1. **Kurucu telefonu:** APK'yı kur, 15–20 sn bekle, alttaki tanı satırının ekran görüntüsü + telefon modeli.
2. **Düşük donanımlı cihaz:** Firebase Console → Test Lab → Robo Test → **Browse** → `app-armeabi-v7a-release.apk` ya da `app-arm64-v8a-release.apk` (APK'lar CI artifact'ında) → fiziksel cihaz listesinden ≈3 GB RAM'li, Android 9–10 bir model (ör. Samsung Galaxy A serisi) → Başlat. Sonuç sayfasındaki **Performance → FPS** grafiğinin ekran görüntüsü.
   - Not: Firebase Test Lab 30 Eylül 2027'de kapanacak (yerine Google Cloud Developer Device Platform). Lansman dönemi testleri için geçiş planlanacak.

### fps hedefi tutmazsa (plan §3)
Düzeltmelerden sonra (çözünürlük ölçeği, örnek sayısı azaltma, katman sayısı) hâlâ Orta < 50 fps veya düşük cihazda < 30 fps ise Godot yeniden değerlendirmesi başlatılır ve burada kaydedilir.

## Faz 1'e ertelenen küçük bulgular
- Google anahtar sunucusu (JWKS) erişilemezse 401 yerine 503 dönülmeli.
- Önbellek boşken MET çökükse her istek MET'e gidiyor (şu an yalnız geliştirme rotası); şehir başına bekleme eklenecek.
- FeedsDO saatlik alarmı ilk kullanıma kadar başlamıyor; üretimden önce zamanlanmış tetikleyici (cron) eklenecek.
- App Check token'ındaki uygulama kimliği, Android uygulaması Firebase'e kaydedilince sabitlenecek.

## FLUX.2 dev nöron maliyeti

- Ölçüm: 8 Aralık 2026, `content/species/build/gen-plates.js` (Faz 1D Görev 2), `@cf/black-forest-labs/flux-2-dev`, 768×1024, 28 adım.
- Kaynak: Workers AI yanıt başlığı `cf-ai-neurons` (pano yerine doğrudan yanıttan okundu; `art-out/log.jsonl`'a da yazılıyor).
- Sonuç: **görsel başına 3.150 nöron** (3 çağrının üçü de aynı). Süre 10–13 sn, JPEG 350 KB civarı.
- Günlük ücretsiz kota 10.000 nöron → günde en çok **3 görsel**. Plan formülü `floor(8500 / 3150)` = **`--batch 2`** (1.500 nöron pay bırakır); pay gerekmiyorsa 3.
- Sonuç: 36 tür × 2 aday = 72 görsel, günde 2–3 görselle **24–36 gün** sürer (plandaki "1–2 gün" tahmini tutmuyor). Seçenekler kurucu/orkestratörün: tür başına 1 aday, daha az adım ya da daha küçük boyut (maliyet büyük olasılıkla adım × piksel ile ölçekleniyor; ölçülmedi).

## Açık riskler
- Kişisel GitHub hesapları başarısız kart onayı yüzünden kilitli; iş `gokdiyar-studio` organizasyonunda sürüyor.
- FLUX.2 modellerinin ticari kullanım şartları lansmandan önce doğrulanacak (`content/art/provenance.yaml`).
- `applicationId` = `com.gokdiyar.gokdiyar`; marka araştırmasından sonra, Play'e ilk yüklemeden önce kesinleşir.
