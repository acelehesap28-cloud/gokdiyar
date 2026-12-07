# Gökdiyar — Tasarım ve Uygulama Planı

> Çalışma adı: **Gökdiyar** (gök + diyar). Android önce, Türkiye ilk pazar (Türkçe + İngilizce), sonra global.
> Tarih: 7 Aralık 2026. Kaynak: 3 araştırma/tasarım workflow'u (dert araştırması, konsept üretimi, sıfır bütçeli mimari + oyun sistemleri + jüri), bağımsız "builder check" ve orkestratör doğrulamaları.

## 1. Bağlam

Kurucu, 22–60 yaş arası her kültürden insanın günde birkaç kez merakla açacağı, içinde para kazanıp harcanan, dolar/euro/sterlin/altın/gümüş/bitcoin ile "neredeyse sınırsız ekonomik özgürlük" hissi veren, AAA görselliğe sahip, güvenli ve kurucuya para kazandıran, eşi görülmemiş bir uygulama istiyor.

Karar yolu:
- Gerçek dertlere dayalı 4 fayda uygulaması önerildi → kurucu hepsini reddetti: "dert lafıma odaklanma, eşi benzeri görülmemiş yeni bir uygulama istiyorum."
- 15 özgün konsept üretildi, benzerleri elendi, 4 finalist sunuldu → kurucu "Gökmaden + Bilinmeyen Diyar harmanı" dedi.
- Harman önerisi onaylandı; kurucu: "ekonomi de hikâye de ağır bassın."
- Bütçe: "Hiç param yok, çözüm bulman lazım." → her şey ücretsiz katmanlarda; tek kaçınılmaz masraf Google Play kaydı (bir kerelik 25 $).
- Çalışma koşulları (kurucunun builder-check cevapları): Claude **Pro** planı — "uygulamayı ufaltma, sırayla yaparız" → **kapsam sabit, tarih kayabilir**; kurucu **tam zamanlı** (30+ saat/hafta, aynı gün müdahale); **üst seviye** Android telefon (8 GB+); görsel tarz (2.5D suluboya, 3D yok, yüz yok) **onaylandı**; lansman **ücretsiz** (satış yapılırsa Play'de ad/telefon/adres herkese açık olacağı için abonelik şirket ya da iş adresi hazır olunca); kart **yalnız 25 $** için → aylık ödeme yok, gelir gelene kadar oyuncu sayısı **davetiye + bekleme listesiyle ~1.800 DAU**'da tutulur.

Hedef sonuç: tam kapsamıyla (küçültülmeden), sıfır aylık maliyetle çalışan, derin ekonomili ve derin hikâyeli bir Android oyun-dünyası; önce Türkiye'de ücretsiz ve davetiyeli lansman (Claude Pro sınırlarıyla tahmini 2027 sonbaharı), ardından finansman + şirket/iş adresiyle para kazanma, sınırın kalkması ve global açılım.

Gerçekçilik notları (kurucuya söylendi):
- "Hiç güvenlik açığı yok" kimse tarafından garanti edilemez; OWASP MASVS/ASVS standardına göre tasarlanır, sorunlar erken yakalanıp defterden geri alınır.
- "AAA" = sanatçı ve bütçe olmadan ulaşılabilecek en iyi seviye: premium stilize 2.5D suluboya doğa günlüğü (kurucu onayladı). İlk gelir bir illüstratöre gider.
- Para uygulamalarında "günde birkaç kez" yerine hedef: günde 2+ sağlıklı açılış (sabah + akşam), bağımlılık mekaniği yok.

## 2. Ürün (onaylanan yön)

**Tek cümle:** Penceren dışındaki gökyüzü, hiçbir insanın görmediği bir gezegene açılan kapı: şehrinin gerçek havası keşif ekibinin havası olur, ekibin sen uyurken keşfeder, ilk bulduğun her şeye sen ad verirsin ve o ad herkes için sonsuza kadar kalır.

### 2.1 Çekirdek döngü
- **Senin göğün = ekibinin göğü.** Kullanıcının şehir düzeyindeki gerçek havası (MET Norway), ekibinin kamp kurduğu bölgenin havasıdır; havaya özgü canlılar ve keşifler çıkar.
- **Gök hasadı:** Gerçek hava pencereleri (≥60 dk aynı hava) malzeme üretir; Gök Kavanozları otomatik dolar, 24 saat tutar (günde iki açılış yeter); pencere sırasında uygulama açıksa +%20 "tanık" bonusu.
- **Keşif ve ad verme:** Ortak, kalıcı gezegen; karolar ilk ulaşıldığında bir kez üretilir ve sonsuza dek kalır. İlk keşfeden türe/yere kalıcı ad verir (rehberli ad kurucu + kurucunun denetlediği serbest metin), ortak Atlas'ta görünür.
- **Mektuplar:** 07:30 Şafak, 12:30 Saha (suluboya tür levhası), 18:30 Kamp (seçim kartı), 20:30 Kamp Ateşi akşam özeti.
- **Piyasa = doğa:** Gerçek altın → Altın Nehri kademesi, BTC dalgalanması → Elektrik Denizi fırtınası; Gök Almanağı 24 saat önceden. Bahis/stake yok; yalnızca hava.

### 2.2 Ekonomi (derin, sağlıklı)
İlkeler: gerçek parayla hiçbir oyun değeri satılmaz; değerli hiçbir şey şansla belirlenmez; nakde dönüş yok; sunucu otoriter; çift taraflı defter; seri kaybı cezası yok.
- **6 gök malzemesi:** Sis Gümüşü (7 gün sonra kararır, Sis Şişesi korur), Yağmur Camı (taşımada %3 kayıp), Güneş Kehribarı, Ayaz Kuvarsı, Rüzgâr İpliği (14 gün sonra yıpranır), Yıldız Tuzu. Tetikleyiciler MET verisinden sunucuda hesaplanır.
- **İklim dengeleme:** pencere-saat başına verim = B × clamp((F_ref/F_yerel)^0,6; 0,5; 4,0); herkese günlük "Sabit Çekim" (şehrin 2 imza malzemesinden 4 birim + 1 dönen birim); aylık şehir değer bütçesi %85–115. Konum hilesi miktarı değil yalnızca malzeme karışımını değiştirir.
- **6 temalı para birimi** (her ekranda "oyun birimi, nakit değeri yok"): S£ Gök Sterlini (Sterlin Cemiyeti, GBP'yi izler), A€ Akademi Eurosu (Euro Akademisi, EUR), F$ Fon Doları (Dolar Coğrafya Fonu, USD), altın mil (sınır tüccarları, altın), gümüş dr (Fener Loncası, gümüş), sat (Özgür Haritacılar, BTC). Kurlar gerçek verinin gecikmeli, yumuşatılmış ve tavanlı "fixing"ine bağlı; oyuncular arası döviz piyasası yok (House FX çevirir) → gerçek piyasaya karşı arbitraj yok.
- **Patronlar (ana kaynak):** keşif verisini farklı paralarla satın alır; fiyat = taban × talep × kur; patron başına küresel günlük bütçe (enflasyon kontrolü).
- **Gök Borsası Çanı:** saatlik tek fiyatlı toplu müzayede (6 pazar) + Teklif Panosu; NPC fiyatına göre ±fiyat bantları; yeni hesaplara 7 günlük deneme süresi; anonim karşı taraf (gerçek parayla ticaret/RMT zorlaşır).
- **Zanaat ve seferler:** 7 bileşen, 5 teçhizat, 2 sefer kiti (lansman); farklı iklim malzemeleri gerektirir → küresel takas. Lonca şirketleri, karakollar, kervanlar v1.1'de.
- **Batma kuyuları:** zanaat ücretleri, ekip ücretleri, erzak, borsa ücreti/makas, teçhizat aşınması, kararma/yıpranma.

### 2.3 Hikâye (derin)
- **Dünya kitabı:** Sky Lattice (havayı maddeye çeviren yüzen mineral sporlar), Susanlar (havayla konuşan, gökyüzünü istiflediği için çöken kayıp uygarlık → istif karşıtı kuralların efsanevi nedeni), Sıfırıncı Sefer (12 yıl önce kaybolan ilk Dünya ekibi; mektupları kervan taşlarında çıkar), Ayna (Lattice uzak gökleri yansıtır → gerçek hava bağlantısının dünya içi açıklaması; Altın Nehri "insanların sakladığına", Elektrik Denizi "korktuklarına ve oynadıklarına" ayarlı).
- **Ekip (lansmanda 4 çekirdek, yüz çizilmez; el yazısı, eskiz, eşya, siluet):** Selin Aydın (haritacı, İstanbul), Dr. Amara Okoye (botanikçi, Lagos/Londra), Mateo Quispe (izci, Cusco), Lin Bao (aşçı, Penang). Diğer 4 karakter tekrar eden NPC (v1.5'te seçilebilir).
- **Sezon 1 "Sis Mektupları":** 5 perde; topluluk kapıları (dünya nitelikleri) + yedek tarihler; Sıfırıncı Sefer mektupları (~40) ve Glif bulmacası; seçim kartları. Gelecek perdeler cihaza şifreli gelir, anahtar sunucu tarafından zamanı gelince verilir (spoiler/veri madenciliği koruması).
- **Gerçek gök olayları:** meteor yağmurları, tutulmalar sabit tarihli etkinlikler olur. 2 Ağustos 2027 gerçek güneş tutulması ("Uzun Gölge") lansmandan önce kalırsa kapalı test/beta topluluğu için yapılır; global lansman sonraki bir gerçek gök olayına bağlanır.

### 2.4 Günlük ritim ve bildirim politikası
- Oturum biçimleri: 2 dk (Şafak mektubu, kavanozlar, bir teklif, Almanak — tek başına tatmin edici olmalı), 10 dk (levha, ad verme, zanaat, Çan emirleri, rota), 45 dk (çok iklimli kit, ortak fırtına, Glif, Atlas).
- Bildirim limitleri kodda sabit: varsayılan en fazla 2/gün (Şafak, Kamp Ateşi); nadir pencere uyarısı isteğe bağlı, en fazla 3/hafta; sessiz saat 22:00–08:00; asla "kaybedeceksin", seri hatırlatması, suçluluk ya da geri sayım mesajı yok.

### 2.5 Gelir modeli (lansmanda kapalı; Faz 4'te açılır)
- **Lansman ücretsizdir (kurucu kararı).** Faturalama altyapısı baştan buna hazır tasarlanır ama lansmanda kapalıdır; Play hesabı "trader değil" kalır.
- **Kâşifler Cemiyeti aboneliği (Faz 4, yapay zekâsız, sunucu maliyeti ~0):** Kamp Hikâyeleri (haftada 2 yan hikâye/ekip üyesi), 4. günlük "Gece Mektubu", yüksek çözünürlüklü levhalar ve sezon Chronicle PDF, Atlas Pro, aylık kozmetik, Cemiyet Salonu oylamaları, destekçi mührü. Önerilen fiyat: TR ₺99,99/ay veya ₺899,99/yıl; global 4,99 $/ay veya 39,99 $/yıl (Faz 4'te kurucu karar verir).
- **Kozmetikler (Faz 4):** doğrudan satış, asla rastgele (kamp temaları, cilt/mürekkep/mühür, siluet kıyafetler, Çan sesleri).
- **Asla satılmaz:** para birimleri, malzeme, teçhizat, karakol, ad hakkı/keşif önceliği, Atlas sırası, borsa avantajı, zaman atlama, rastgele ödül, kişisel veri. Reklam yok.
- **Sonra:** Cemiyet Patron yapay zekâ katmanı (kişiye özel mektup/yanıt; model ve tavanlar kurucu kararı), baskı mağazası + yıllık basılı Atlas (şirket gerekir), sponsorlu sezonlar, keşfedene telif (önce baskı kredisi/bağış, gerçek para v2).

## 3. Teknik karar

Değerlendirilen yaklaşımlar:
- **A) Kod öncelikli — Flutter + Cloudflare:** gölgelendiriciler Vulkan ve OpenGL ES yollarında çalışır (Android 10 altı dahil), metin/arayüz ağırlıklı ürüne en uygun çerçeve, resmî eklentiler (oturum, App Check, FCM, Crashlytics, faturalama — in_app_purchase_android PBL 9.1.0), CLI ve web önizleme zayıf laptopta çalışır, aynı kod/shader iOS'a gider.
- **B) Motor öncelikli — Godot 4.7 + Cloudflare:** daha zengin oluşturucu ve metin tabanlı sahneler; ama kendi Kotlin köprüsünü (oturum, Play Integrity, FCM) yazmak, App Check SDK'sı yok, TalkBack sorunları, yapay zekânın .tscn/UID dosyalarında kırılganlığı, iOS için Swift eklentileri.
- Elenenler: Unity 6 (editör 8 GB RAM ister, GUI bağımlı, CI lisans aktivasyonu kırılgan), Jetpack Compose (AGSL gölgelendiriciler API 33+ ister; Türkiye'de Android 11–12 cihazların ~%17–21'i dışarıda kalır).

**Seçilen: hibrit — Flutter istemci + Cloudflare ücretsiz arka uç (tek yazar Economy Durable Object) + Firebase Spark.** Kurucu 2.5D suluboya tarzı onayladığı için 3D motor gerekmez.
- Geri dönüş kapısı: gölgelendirici denemesi küre + suluboya levha + mürekkep mektubu için kurucunun telefonunda Orta katmanda ≥50 fps ve Firebase Test Lab'daki ≈3 GB düşük seviyeli bir cihazda Düşük katmanda ≥30 fps göstermezse (düzeltmelerden sonra) Godot yeniden değerlendirilir; Godot spike planı hazır.

## 4. Mimari

### 4.1 İstemci (Flutter 3.50.x, Dart 3.13; sürümler proje başında pubspec.lock ile sabitlenir)
- **Küre:** tek fragment shader — ışın-küre kesişimi, yapım zamanında üretilen 4096×2048 boyalı albedo + yükseklik haritası, gerçek UTC'den güneş vektörü (oyuncunun gecesi = ekibin gecesi), sunucunun saatlik 256×128 gök haritasından bulutlar, suluboya bitişi (kenar koyulaşması, granülasyon, kâğıt dokusu, mürekkep konturu). Orta/Yüksek 0,6–0,8 çözünürlük ölçeği; Düşük katman CI'da başsız işlenmiş 64 karelik sprite sayfası.
- **Sefer haritası/kamp:** Flame (kamera, paralaks katmanlar, dokunma hedefleri); hava prosedürel shader katmanı (yağmur, sis, kar); ateşböceği/kıvılcım Canvas.drawAtlas havuzu.
- **Mektuplar:** mürekkep açılma shader'ı, sayfa kıvrılma, CC0 kâğıt dokuları, ekip üyesi başına bir OFL el yazısı fontu (Türkçe karakter kontrolü) + "okunaklı" font seçeneği, büyük metinde yeniden akış.
- **Tür levhaları:** genom → Canvas'ta parçalar → suluboya shader → bir kez PNG olarak işlenip cihazda önbelleklenir.
- **Diğer ekranlar** (Borsa, patronlar, Atlas, ayarlar, davetiye/bekleme listesi, hesap silme; Faz 4'te abonelik): standart Flutter widget'ları.
- **Performans bütçesi:** 60 fps hedef, 30 fps otomatik geri düşüş; 3 GB telefonda doku belleği ≤300 MB; ilk açılışta 3 sn ölçümle kalite katmanı; shader ısıtma açılış ekranında; kötü OpenGL sürücüleri için Remote Config kara listesi; ImageFilter.shader yalnız Impeller'da çalıştığı için her efektin Paint.shader yedeği; boşta animasyon yok; soğuk açılış ≤3 sn.
- **Monorepo (Melos tarzı):**
  - `apps/gokdiyar` (dev/staging/prod flavor), `apps/admin` (Flutter web yönetim konsolu, Static Assets'ten sunulur)
  - `packages/core_model` (OpenAPI'den üretilen modeller, int64 para tipleri), `core_net` (Firebase ID token + App Check başlıkları, UUIDv7 idempotency, geri çekilmeli tekrar, çevrimdışı kuyruk), `core_storage` (drift/SQLite: içerik paketleri, mektup arşivi, levha önbelleği, eylem kuyruğu), `core_rng` (PCG32 + xxHash32, TS sunucuyla ortak altın test vektörleri), `tr_morph` (ünlü uyumu, ünsüz yumuşaması, kaynaştırma harfleri, kesme işareti, trLower/trUpper), `content_runtime` (storylet motoru, gramer genişletici, mektup ve akşam özeti oluşturucu), `species_render`, `shaders` (*.frag), `feature_*` (globe, map, letters, atlas, exchange, crafting, patrons, events, settings), `ui_kit`.
- **Kütüphaneler:** flutter_riverpod, go_router, drift, freezed/json_serializable, firebase_core/auth/app_check/messaging/crashlytics/performance/remote_config, flutter_local_notifications (3 günlük mektup yerel zamanlanır → sunucu maliyeti sıfır), flame, intl + gen-l10n (TR/EN ARB); in_app_purchase Faz 4'te.

### 4.2 Arka uç (Cloudflare Workers ücretsiz planı; kart gerekmez)
- TypeScript (strict) + Hono + zod + jose; testler gerçek Workers çalışma zamanında (vitest + @cloudflare/vitest-pool-workers); tek el yazımı `openapi.yaml` sözleşmesi → CI TypeScript ve Dart modellerini üretir, sapma olursa başarısız olur.
- **api Worker:** `/v1/sync` (uygulama açılışında tek çağrı, delta paketi), `/v1/act` (idempotency anahtarlı tekil mutasyonlar), `/v1/atlas/*`, `/v1/invite/*` (davetiye ve bekleme listesi), `/admin/api/*`; Faz 4'te `/v1/purchase/verify`. Firebase ID token + App Check JWT doğrulama (önbellekli JWKS), KV'den yönetici (governor) seviyesi, hız sınırlama.
- **Economy DO (tek örnek, Türkiye'ye yakın konum ipucu, SQLite):** defter, bakiyeler, eşyalar, emirler, Çanlar, dolumlar, patron masaları ve bütçeleri, House FX fixingleri, oyuncu ekonomi durumu (talepler, deneme süresi, tavanlar), denetim günlüğü. Her ekonomik eylem tek `ctx.storage.transactionSync` içinde, içinde `await` yok; hash zinciri senkron SHA-256. Saatlik alarm Çan'ı temizler, dolumları 100–200'lük parçalarla yerleştirir (10 ms CPU bütçesi), gece artımlı dışa aktarım imlecini ilerletir.
- **Feeds DO (alarmla):** MET Norway (aktif şehir kümesi başına, çağrı başına ≤40 alt istek, Cache API, hava değişince D1'e weather_window yazımı), günlük ECB kurları, günlük MetalCharts altın/gümüş, saatlik borsa BTC (yalnız türetilmiş değer) → Altın Nehri kademesi, Elektrik Denizi seviyesi, Gök Almanağı.
- **D1 "core":** oyuncular, davetiyeler ve bekleme listesi, ekip hafızası, şehir kümeleri, hava pencereleri, karolar, türler, keşifler, adlar ve moderasyon, şikâyetler, arkadaşlar/hediyeler, dünya nitelikleri ve kapılar, bölüm anahtarları, piyasa doğası, veri anlık görüntüleri, gecikmeli admin işlemleri (Faz 4'te abonelikler). İlk keşfeden yarışı çakışmasız INSERT ile çözülür. Time Travel 7 gün. `archive_YYYY` veritabanları hash zincirli defter geçmişini alır.
- **Static Assets (ücretsiz, sınırsız istek):** Ed25519 imzalı içerik paketleri, perde başına AES-GCM şifreli hikâye paketleri, sanat atlasları, küre dokuları, fontlar, ses, admin web uygulaması, yasal sayfalar (gizlilik, şartlar, web hesap silme formu, atıflar, security.txt).
- **Queues** (moderasyon işleri, push dağıtımı), **Workers AI** (ad ön-moderasyonu için çok dilli Qwen3-30B-A3B ≈1 nöron/kontrol; yapım zamanı FLUX görselleri), **KV** (governor seviyesi + özellik bayrakları, ≤96 yazım/gün), **Cron** (5 limit; yalnızca DO alarmlarını başlatır: 15 dk governor kullanım yoklaması, saatlik dünya tikleri/kapılar/anahtar yayını, 00:10 UTC gün dönümü, 03:00 UTC mutabakat + dışa aktarım, 1 yedek).
- **Firebase Spark (kart gerekmez):** Auth (anonim başla, ticaret/ad için Google hesabı bağla), App Check (Play Integrity sağlayıcı), FCM (konu bazlı push, Worker'dan HTTP v1), Crashlytics, Performance, Remote Config, App Distribution, Test Lab (günde 5 fiziksel + 10 sanal). Firebase Analytics v1'de yok (KVKK yükü).

### 4.3 İçerik hattı (yapay zekâ = yapım zamanı)
- `content/` (özel repo): `bible/` (canon.md TR+EN, canon_facts.yaml — kimlikli atomik gerçekler ve sezon görünürlüğü, timeline.yaml), `mysteries/graph.yaml` (sır → ipuçları → dünya kapıları → bölüm), `crew/<üye>/` (voice.md, lexicon.yaml, arc.yaml durum makinesi, quirks.yaml, ikili modüller), `storylets/*.yaml`, `grammars/{tr,en}/` (tipli yuvalar + morfoloji etiketleri, ör. `{species.name|acc}`), `fragments/{tr,en}/`, `species/` (vücut planları, parametrik parça üreticileri, paletler, Latince morfemler), `economy/*.yaml` (tek kaynak → sunucu yapılandırması + istemci paketi), `events/`, `seasons/`, `locales/`, `art/provenance.yaml`, `schemas/`.
- **Yazım döngüsü:** kurucu kısa Türkçe brif yazar → Claude Code oturum başına 100–300 öğe üretir (TR ve EN ayrı ayrı yerel yazılır, çeviri değil) → CI: JSON-Schema, kanon tutarlılığı, yuva çözümü, mektup başına ~100.000 örnekli gramer fuzz (uzunluk, yasaklı kelime, çözülmemiş yuva, tekrar oranı), tr_morph altın testleri (500+ vaka) + Zemberek ile CI doğrulaması (doğrulanacak), ekonomi dosyalarında simülasyon → 1.000 rastgele mektup/levhalık HTML örnek raporu → kurucu (tam zamanlı) telefonda okur, Claude Code düzeltir.
- Lansman hacmi: ekip üyesi ve dil başına ~600 parça, ~300 storylet, ~40 Sıfırıncı Sefer mektubu.

### 4.4 Sanat hattı (sıfır maliyet)
- Önce metin olarak **sanat kitabı** (≤24 pigment palet, çizgi kalınlıkları, yıkama kuralları, kâğıt türleri, tipografi, kompozisyon grameri); tüm üreticiler ve görsel istemleri ona dayanır. İlk iş bu tarzda örnek görseller; kurucu onaylamadan ilerlenmez.
- **Gölgelendirici sanat yönetmenidir:** karışık kaynaklı görseller tek elden çıkmış gibi görünür.
- **Türler:** Claude Code'un yazdığı parametrik TypeScript parça üreticileri → SVG → CI'da resvg ile doku atlasları; ~120 vücut planı → binlerce varyant.
- **Lisansı net ham malzeme:** Haeckel *Kunstformen der Natur* (kamu malı), Biodiversity Heritage Library'de kamu malı işaretli öğeler (tek tek kontrol; bazıları CC BY-NC), Smithsonian ve The Met Open Access (CC0), ambientCG ve Poly Haven (CC0). Her dosya `art/provenance.yaml`'a girer.
- **Yapım zamanı yapay zekâ görselleri:** FLUX.1 schnell (Apache-2.0), Workers AI ücretsiz günlük 10.000 nöron (1024² 4 adım ≈58 nöron → en fazla ~170/gün, plan ~100/gün); zamanlanmış GitHub Action; yalnızca parça sayfaları, arazi levhaları, kâğıt/yıkama dokuları (asla tam canlı ya da ekip yüzü); kurucu telefonda temas sayfasından seçer. Laptopta hiç yerel üretim yok.

### 4.5 Veri kaynakları
- **Hava:** MET Norway Locationforecast (NLOD 2.0 + CC BY 4.0, ticari kullanım serbest, "Data from MET Norway" atfı, tanımlayıcı User-Agent, <20 istek/sn, Expires/If-Modified-Since, en fazla 4 ondalık koordinat, mobil uygulamalar kendi önbellek vekilini kullanmalı → Worker bu vekil). Open-Meteo hariç (ücretsiz katman ticari değil).
- **Kurlar:** ECB referans kurları (günlük, doğrudan XML).
- **Altın/gümüş:** MetalCharts (ücretsiz katman ticari kullanıma izin veriyor; günlük yoklama).
- **BTC:** borsa açık ticker'ı (Kraken, yedek Coinbase); yalnızca türetilmiş oyun değeri, ekranda gösterilmez; ticari kullanım için yazılı izin istenir (kurucu onayıyla); izin yoksa yedek: Elektrik Denizi uzay havası verisiyle çalışır, sat kuru dondurulur.
- Ekonomik etkiler gecikmeli günlük kapanışları kullanır; saatlik veri yalnızca görsellere.

### 4.6 Güvenlik
- Standart: istemci için OWASP MASVS v2 (L1 + seçili dayanıklılık kontrolleri), API için ASVS L2.
- Korunanlar: defter ve bakiyeler, Çan müzayedesi, Atlas adları, hesaplar, admin yetkileri, gizli anahtarlar, hikâye paketleri, ücretsiz kota (erişilebilirlik), davetiye sistemi, premium yapay zekâ bütçesi (sonra), kişisel veri (Firebase UID, şehir kümesi, IP; Faz 4'te satın alma jetonları).
- Kontroller:
  - Kimlik: anonim başlangıç, ticaret ve ad için Google bağlama (Credential Manager); jose ile issuer/audience/expiry doğrulama; hassas işlemlerde son 1 saat içinde kimlik doğrulama; her çağrıda App Check (Play Integrity); değer taşıyan işlemlerde taze sınırlı-kullanım jetonu; v1.1'de requestHash bağlı Play Integrity standart istekleri (düşük bütünlüklü cihaz oynar ama ticaret/ad yapamaz).
  - Kurcalama: sunucu her şeye karar verir (istemci yalnızca niyet gönderir); tek transactionSync; CHECK kısıtları (negatif bakiye imkânsız); idempotency anahtarları; düzeltmeler yalnızca telafi kayıtlarıyla.
  - Bütünlük: hash zinciri + gecelik mutabakat (varlık başına toplam = 0), ihlalde otomatik dondurma (kurucu aynı gün müdahale eder); zincir başı her gece özel repo'ya işlenir.
  - Kötüye kullanım: fiyat bantları, 7 gün deneme süresi, anonim toplu müzayede, hava zamanıyla sınırlı değer, gecelik ilişki grafiği işi (çoklu hesap/RMT halkaları), tek kullanımlık ve hız sınırlı davetiye kodları, geri alma.
  - İçerik: rehberli ad kurucu varsayılan; kara listeler; 48 saatlik şikâyet penceresiyle geçici görünürlük; kurucunun yönettiği insan kuyruğu; Türkçe büyük/küçük harf normalizasyonu; kullanıcı metni yapay zekâ istemlerine asla talimat olarak girmez (yalnızca veri, sınırlandırılmış alanlar).
  - Operasyon: tehlikeli admin işlemlerinde 24 saat gecikme, acil durdurma anahtarları, çalışma kılavuzları, Telegram uyarıları, gizli anahtarlar Wrangler/GitHub secrets'ta; herkese açık güvenlik açığı bildirme politikası; gelir tetiğinde ücretli sızma testi.

### 4.7 Ücretsiz katman kapasitesi ve ölçekleme
- Bağlayıcı sınır: Durable Object satır yazımı (100.000/gün) → **planlama sayısı ~2.000 DAU** (~10–14 bin MAU), teorik ~3.000. Kotayı tutan mühendislik: açılış başına tek sync, kavanozların talepte tembel hesaplanması, hava satırının yalnız değişimde yazılması, önbellekli Atlas görüntüleri, mektup ve levhaların cihazda üretilmesi.
- **Kurucu kararı: aylık ödeme yok.** Bu yüzden gelir gelene kadar **davetiye kodu + bekleme listesi** ile günlük oyuncu ~1.800'de tutulur (governor otomatik ayarlar). Sınır aşılırsa fatura değil hata oluşur → "kamp dinleniyor" salt-okuma modu + %70 kota uyarısı. Play Integrity kota artışı ücretsizdir (kapalı testte istenir).
- **Faz 4'ten itibaren ücretli adımlar ve tetikleri:** (1) Workers Paid 5 $/ay — davetiye sınırı kaldırılırken (≈4–5 Türk abone karşılar; 20–30 bin DAU'ya kadar ~5–8 $/ay); (2) alan adı (~10–15 $/yıl); (3) ilk ödeme öncesi muhasebeci (GVK 20/B); (4) Anthropic API kredileri — ≥150 abone veya 2 ay ≥300 $ net + kurucunun model kararı; (5) ≥500 $/ay net'te illüstratör; (6) ≥1.500 $/ay net'te sızma testi; (7) ≥400 $/ay net'te Apple Developer + Codemagic (iOS); (8) R2; (9) AB/BK temsilcisi ve avukat.

## 5. İlk sürüm kapsamı (kurucu kararı: kapsam küçültülmez)

### 5.1 Dikey kesit (tahmini 2027 ilkbaharı)
- Mistcoast bölgesi küre + kamp haritası (~120 karo), Düşük/Orta/Yüksek katmanlar; paketlenmiş listeden şehir seçimi (yalnızca küme kimliği gönderilir).
- Gerçek MET havası → pencereler → Gök Kavanozları → defter, Sabit Çekim; sis, yağmur, açık gece malzemeleri canlı.
- Economy DO eylemleri: talep, satış, Sis Şişesi zanaati (kararma ile); 2 patron (S£, A€) talep eğrileriyle.
- Tek ekip üyesi Selin: TR ve EN Şafak mektupları (dil başına ~150 parça); Kamp Ateşi v1.
- Tür keşfi → suluboya levha → ad verme; Atlas listesi ve tür sayfası.
- Yerel bildirimler, gizlilik bildirimi, uygulama içi + web hesap silme, Crashlytics, CI → App Distribution ve Play internal track.
- **Kesit kapısı (G1):** kurucu 7 gün üst üste + 5 arkadaş oynar; çökmesiz oturum ≥%99; 50 Türkçe mektup örneğinin ≥%90'ı kurucuya doğal gelir. Kapalı test, ilk kurulabilir yapı hazır olur olmaz (kesit bitmeden) başlar.

### 5.2 Lansman MVP (Türkiye, TR + EN; ücretsiz ve davetiyeli; tahmini 2027 sonbaharı)
- Dünya: Mistcoast ~400 altıgen karo, 3 biyom; karolar ilk ulaşımda bir kez üretilir, kalıcı.
- Ekonomi: 6 malzeme; 6 para birimi ve patron (ilk 14 günde kademeli açılır); zanaat 7 bileşen / 5 teçhizat / 2 sefer kiti; 6 pazarda saatlik Çan + Teklif Panosu; House FX ve taban/tavan kotasyonları; fiyat bantları ve 7 gün deneme; Altın Nehri, Elektrik Denizi, Gök Almanağı; gecelik değişmez kontroller ve artımlı dışa aktarım.
- Hikâye: Sezon 1 "Sis Mektupları" 5 perde (topluluk kapıları + yedek tarihler); 4 çekirdek ekip Sezon 1 yayları; 4 NPC; ekip üyesi/dil başına ~600 parça, ~300 storylet; Sıfırıncı Sefer mektupları (~40) ve Glif bulmacası; seçim kartları; Kamp Ateşi.
- Sosyal: kod/QR ile arkadaşlık; mektup arkadaşı gök hediyeleri (alıcıya bağlı, satılamaz); ortak Elektrik Denizi fırtınası; yalnızca hazır ifadeler (serbest sohbet yok).
- Erişim: davetiye kodu + bekleme listesi, günlük oyuncu sınırı ~1.800 (governor).
- Para: lansmanda satış ve reklam yok (kurucu kararı); faturalama altyapısı Faz 4'e hazır ama kapalı.
- Operasyon: admin konsolu ve governor, güvenlik açığı bildirme politikası, yasal sayfalar ve atıf ekranı, Remote Config GPU kara listesi.
- **MVP'de yok:** abonelik ve kozmetik satışı (Faz 4), şirketler/karakollar/kervanlar, Gümüş Bataklıkları ve Ticaret Rüzgârları, premium yapay zekâ, iOS, baskı mağazası, serbest sohbet, ek diller, 8 karakterden seçim, Pub/Sub gerçek zamanlı Play bildirimleri, R2.

## 6. Yol haritası (kapsam sabit, sırayla; tarih kayabilir)

Süreler Claude Pro planının 5 saatlik ve haftalık kullanım sınırlarına göre tahmindir; kurucu tam zamanlı olduğu için yapay zekâ dışı işler (okuma, görsel seçimi, test, test kullanıcıları, formlar, finansman başvuruları) paralel yürür.

| Faz | Tahmini süre | İçerik | Kapı |
|---|---|---|---|
| 0 Temeller | 4–6 hafta (Ara 2026 – Oca 2027) | **Kurucu:** Play Console kişisel hesap (25 $, ön ödemeli olmayan kart, kimlik doğrulama, "trader değil" beyanı); Firebase Spark projesi; ücretsiz Cloudflare hesabı; özel GitHub repoları; MET Norway şartlarını kabul; 20–25 Android test kullanıcısı listesi; ücretsiz marka araştırması (TÜRKPATENT, EUIPO, WIPO). **Claude Code:** sanat kitabı + görsel tarz örnekleri (suluboya küre, tür levhası, mektup sayfası); monorepo + CI; küre shader denemesi; Firebase Auth + App Check'li `/v1/sync`; özellik testli Economy DO defter çekirdeği; 3 şehirlik MET vekili. | **G0:** kurucu örnek görselleri onaylar; küre kurucunun telefonunda Yüksek ≥60 / Orta ≥50 fps; Test Lab'daki ≈3 GB cihazda Düşük ≥30 fps; CI'dan imzalı APK telefonda kurulu; defter özellik testleri geçer |
| 1 Dikey kesit | 8–12 hafta | Bölüm 5.1; ilk kurulabilir yapı hazır olur olmaz kapalı test başlar (15–25 kişi, ≥14 gün kesintisiz, haftalık güncelleme); Cloud projesi Play Console'a bağlanır, Integrity kota artışı istenir; ardından üretim erişimi başvurusu | **G1** (5.1) + Play üretim erişimi |
| 2 MVP derinliği | 14–22 hafta | Bölüm 5.2'nin tamamı: tüm malzeme/para birimleri, zanaat katmanları, Çan, House; piyasa doğası ve Almanak; 4 ekip sesi ve Sezon 1 Perde I–V; sosyal; davetiye/bekleme listesi; admin, governor, dışa aktarım; Veri güvenliği formu, IARC yaş derecelendirmesi | **G2:** simülasyon kapıları geçer; 14 gün testte sıfır defter ihlali; MASVS/ASVS listesi tamam, ZAP ve MobSF temiz; test grubunda D7 ≥%20 |
| 3 Sertleştirme + ücretsiz TR lansmanı | 4–6 hafta (tahmini 2027 sonbaharı) | Sınırlı yük testleri; TR/EN mağaza sayfası; kademeli yayın %10 → %50 → %100; davetiye sınırı ~1.800 DAU | Vitals eşikleri; çökmesiz ≥%99,5 |
| 4 Para kazanma ve büyüme | şirket/iş adresi hazır olunca | Lansman verileriyle finansman başvurusu (TÜBİTAK 1812 BiGG Yatırım vb.; çağrı tarihleri TÜBİTAK sayfasından takip) → şirket ya da kullanılabilir iş adresi → Play'de trader; Kâşifler Cemiyeti aboneliği + kozmetikler; davetiye sınırının kalkması; Workers Paid; 4.7'deki diğer ücretli adımlar | İlk gelir; abone başına net > sunucu maliyeti |
| 5 v1.1 + global İngilizce | Faz 4 sonrası | Paylaşımlı defterli şirketler ve sözleşmeler; karakollar, kervanlar; Gümüş Bataklıkları, Ticaret Rüzgârları; Sezon 2 ve iklimler arası ortak seferler; global lansman bir gerçek gök olayına bağlanır (önce AB dışı); gelir tetiği + model kararıyla Patron yapay zekâ katmanı | — |
| 6 v1.5 | sonra | iOS (Codemagic), 8 ekip seçimi, İspanyolca/Almanca/Arapça (ücretli ana dil denetçisiyle), Sezon 3 Teoriler panosu, baskı mağazası pilotu | — |
| 7 v2 | sonra | İkinci kıta, Fener Kulesi mega projesi, yıllık basılı Atlas, sponsorlu sezonlar, gerçek para telifleri | — |

**Claude Pro ile çalışma düzeni:**
- İş, 5 saatlik pencerelere ve haftalık sınıra sığan küçük, bitirilebilir görevlere bölünür; her oturum sonunda ilerleme repo'ya işlenir (limit dolunca kaldığı yerden devam).
- Model yönlendirmesi (CLAUDE.md): rutin kodlama Sonnet, kısa aramalar Haiku, mimari/güvenlik/ekonomi kritik işler Opus.
- Çoklu ajan workflow'ları yalnızca kritik incelemelerde (ekonomi, kimlik doğrulama, güvenlik) kullanılır; ultracode modu uygulamada kapalı tutulur.
- İçerik üretimi toplu oturumlarla; kurucu aynı anda okuma, görsel seçimi, test ve formlarla ilerler.

**Onaydan sonraki ilk adımlar (sırasıyla):**
1. Tam tasarım belgelerini (jüri kararı + üç tasarım belgesi) repo'da `docs/design/` altına kaydetmek. Ham çıktılar şu an geçici klasörde: `C:\Users\Lenovo\AppData\Local\Temp\claude\15ffcf77c2e9422a\465f8b3b-48ab-40f2-ba9b-5e4f00ef9608\tasks\wj06wo7e5.output` (jüri + belgeler; oyun sistemleri belgesi ayrıntılı ekonomi ve hikâye şartnamesidir) ve `...\tasks\wfcz999wj.output` (iki mimari belgesi). Repo `C:\Users\Lenovo\Desktop\human` içinde `git init` ile başlar.
2. Faz 0 için görev düzeyinde ayrıntılı uygulama planı (superpowers:writing-plans).
3. Sanat kitabı ve görsel tarz örnekleri (kurucu onaylar), monorepo iskeleti (`apps/`, `packages/`, `server/`, `content/`, `docs/`), CI iş akışları, küre shader denemesi.

## 7. Doğrulama

1. **Otomatik testler (her PR):**
   - Ekonomi: birim + fast-check özellik testleri (varlık başına değer korunur, oyuncu bakiyesi asla negatif değil, aynı idempotency anahtarı bir kez uygulanır, Çan temizleme kaba kuvvet referansla eşleşir, fiyat bantları, deterministik oransal dolum); 50 paralel kopya isteğin tek etki ürettiğini gösteren eşzamanlılık testi (vitest-pool-workers).
   - API: openapi.yaml sözleşme testleri, zod fuzz (geçersiz/aşırı büyük girdi), kimlik negatifleri (süresi dolmuş/sahte token, yanlış audience, App Check eksik), davetiye kötüye kullanımı (tekrar, kaba kuvvet).
   - Diller arası: Dart ve TypeScript PCG32, xxHash32, karo ve tür kimliklerinde aynı altın vektörleri üretmeli.
   - İçerik: şema, kanon, yuva kontrolleri; ekip üyesi başına ~100.000 mektuplık gramer fuzz; tr_morph altın testleri.
   - İstemci: dart analyze, birim ve widget testleri, arayüz altın testleri (shader'lar her zaman gerçek cihazda kontrol edilir).
   - Statik/güvenlik: Semgrep CE, osv-scanner, gitleaks, Dependabot; her sürüm APK'sında MobSF; staging'de ZAP baseline; 16 KB sayfa hizalama ve APK boyut kapıları.
2. **Ekonomi simülasyonu (ekonomi yapılandırması değişince CI kapısı):** sunucuyla aynı TS fiyat fonksiyonları; 30 iklimde 5.000 ajan (sıradan, tüccar, istifçi, zanaatkâr, bot çiftliği, çoklu hesap halkası, RMT halkası, gerçek piyasayı bilen "her şeyi bilen" tüccar); 90 gün ve tam sezon. Geçme ölçütleri: sezon batma ≥ kaynakların %90'ı; Gök Fiyat Endeksi sezonda ±%5; haftalık aktif oyuncu başına para ≤%3/ay büyür; Gini >0,65 uyarısı; şehir başına aylık değer %85–115; her şeyi bilen tüccar makastan fazla kazanamaz; RMT halkasının hesap başına haftalık taşıyabildiği değer eşiğin altında; bot çiftliği saatte sıradan insandan az kazanır.
3. **Ücretsiz katman içinde yük testleri:** yerel workerd ile uç nokta başına CPU ms, yazılan satır, alt istek ölçümü (p95 CPU >5 ms veya eylem başına satır bütçesi aşılırsa CI başarısız); 20.000 emirli sentetik Çan; davetiye sınırı ve governor'ın ~1.800 DAU'da devreye girdiğinin testi; lansman öncesi GitHub Actions'tan tek, sınırlı (≤10.000 istek) k6 patlaması.
4. **Cihaz testi:** kurucunun üst seviye telefonunda her gün (Play internal / App Distribution) — hedef kitleyi temsil etmediği için düşük seviye kapsamı her gece Firebase Test Lab (≈3 GB, Android 9–10 cihaz dahil) ve mümkünse ödünç eski telefonlarla sağlanır; uygulama içi tanı katmanı (fps, Vulkan/OpenGL ES, bellek, kalite katmanı); Firebase Performance; Android vitals eşiklerinin altında kalmak (çökme ~%1,09, ANR ~%0,47; güncel değerler kontrol edilecek).
5. **Oyun testleri:** haftalık kurucu oturumları; kapalı test grubuna haftalık Türkçe anket (mektup okunma oranı, kafa karıştıran ekranlar, hikâye anlaşılırlığı, iklimler arası takas sıklığı).
6. **Güvenlik testi:** MASVS L1 + ASVS L2 kontrol listeleri; kötüye kullanım senaryoları (tekrarlanan/yarışan istekler, negatif/taşan miktarlar, fiyat bandı atlatma, bağlantılı hesaplarla kendine satış, şehir sahteciliği, ad enjeksiyonu, davetiye kötüye kullanımı, premium yapay zekâ için istem enjeksiyonu derlemi); ekonomi veya kimlik doğrulamaya dokunan her PR'da Claude Code /security-review + bağımsız inceleyici ajan.
7. **Operasyon kontrolleri:** gecelik değişmezler ve hash zinciri çapası; aylık geri yükleme tatbikatı (arşivden staging Economy DO'yu yeniden kurup zinciri doğrulama); D1 Time Travel tatbikatı; %70 kota uyarısı.
8. **Başarı ölçütleri (hedef):** çökmesiz oturum ≥%99,5; 3 GB cihazda soğuk açılış ≤3 sn; Adreno 610 / Mali-G52 sınıfında Orta katman 60 fps; D1 %40, D7 %18, D30 %8; günlük oyuncu başına ≥2,5 açılış; mektupların ≥%60'ı açılır, oyuncuların ≥%25'i topluluk kapısına katkı verir; 1. hafta oyuncularının ≥%35'i iklimler arası takas yapar; sıfır defter ihlali; Çan temizleme medyanı <60 sn; Faz 4'ten sonra 3. ayda MAU'nun ≥%2'si abone, iade <%3.

## 8. Kararlar

**Kurucunun verdiği kararlar:**
- Gökdiyar harmanı; ekonomi + hikâye eşit ağırlık; Android önce.
- Sıfır bütçe; kart yalnız Play kaydı (25 $) için; aylık ödeme yok → davetiye/bekleme listesiyle ~1.800 DAU sınırı.
- Claude Pro planı; "uygulamayı ufaltma, sırayla yaparız" → kapsam sabit, tarih kayabilir.
- Kurucu tam zamanlı (30+ saat/hafta), aynı gün müdahale.
- Üst seviye Android telefon (düşük seviye testleri Test Lab ve ödünç telefonlarla).
- Görsel tarz: 2.5D suluboya doğa günlüğü, 3D yok, yüz yok — onaylandı.
- Lansman ücretsiz; abonelik/kozmetik şirket ya da iş adresi hazır olunca (Faz 4).

**Orkestratörün kararları (kurucu değiştirebilir):** Flutter + Cloudflare + Firebase hibrit mimari (Godot yedek); gümüş 6. para birimi (kurucunun ilk listesindeydi); lansmanda 4 çekirdek ekip; para birimleri temalı adlarla ("GBP'yi izler" açıklamasıyla); Türkiye → AB dışı İngilizce → AB sırası; telifler önce baskı kredisi/bağış; KVKK yurt dışı aktarım evrakı (standart sözleşmeler, 5 iş günü içinde bildirim) hazırlanır; kapalı test ilk kurulabilir yapıyla erken başlar; G0'a kurucunun görsel onayı eklendi; "Gökdiyar" marka araştırmasına kadar çalışma adı; Pro sınırları için model yönlendirmesi ve workflow'ların yalnızca kritik incelemelerde kullanılması.

**Sonraki fazlarda sorulacaklar:** BTC/altın/gümüş veri sağlayıcılarına kurucu adına izin yazısı göndermek (Faz 0, onay gerekir); finansman yolu ve şirket/iş adresi (Faz 3–4); abonelik fiyatları (Faz 4); vergi yolu (ilk ödeme öncesi; öneri GVK 20/B + ayrı banka hesabı, muhasebeci kontrolü); premium yapay zekâ modeli ve tavanlar (Faz 5; öneri Opus 5.5 varsayılan, ~50 gerçek Türkçe mektupla kör karşılaştırmadan sonra); "Gökdiyar" adının kesinleşmesi (marka araştırmasından sonra).

## 9. Başlıca riskler
- **Claude Pro kullanım sınırları:** tek mühendis ve yazar Claude Code; Pro'nun 5 saatlik ve haftalık sınırları takvimi belirler (bu tasarım çalışması bile bir kez sınıra takıldı) → küçük görevler, model yönlendirmesi, workflow'ları yalnız kritik incelemelerde kullanma, her oturumun repo'ya işlenmesi; kapsam küçülmez, tarih kayar.
- **Lansmanda gelir yok:** ücretsiz lansman + aylık ödeme yok → büyüme ~1.800 DAU'da sınırlı; para kazanma şirket/iş adresi ve finansmana bağlı → lansman verileriyle BiGG başvurusu, Faz 4 hazırlığı erken başlar.
- **AAA beklenti açığı:** sanatçı/bütçe yokken hedef premium stilize 2.5D (kurucu onayladı) → G0'da görsel onay, katı sanat kitabı, ilk gelir illüstratöre.
- **İçerik üretim hızı:** sezon başına ~4.800 TR+EN parça + 300 storylet; Pro limitleri → toplu oturumlar, fuzz/lint kapıları, telefonda HTML rapor, 8 yerine 4 ekip; kurucu tam zamanlı okur.
- **Ücretsiz katman tavanı:** viral bir sıçrama ekonomiyi kilitleyebilir → davetiye/bekleme listesiyle ~1.800 DAU sınırı, governor, salt-okuma modu; Workers Paid ancak Faz 4'te.
- **Herkese açık adres:** satış yapılınca Play "trader" olur, 1 Mart 2027'den itibaren telefon ve adres görünür → kurucu kararıyla lansman ücretsiz; para kazanma şirket ya da iş adresiyle.
- **BTC veri lisansı doğrulanmadı** → yalnızca türetilmiş değer, yazılı izin, uzay havası yedeği.
- **Ekonomi karmaşıklığı** 22–60 yaş sıradan oyuncuyu bunaltabilir → kademeli açılış, mektuplarda ekip tavsiyesi, en iyi patrona otomatik satış, kendi başına yeterli 2 dakikalık oturum.
- **Yapay zekânın yazdığı para kodunda gizli hata** → tek yazar işlemler, özellik + eşzamanlılık testleri, otomatik dondurmalı değişmezler, her ekonomi PR'ında ikinci inceleyici ajan.
- **Cihaz parçalanması** (bütçe Mali/PowerVR GPU'larda Impeller/OpenGL ES hataları; kurucunun telefonu üst seviye) → Paint.shader yedekleri, kalite katmanları, Remote Config kara listesi, her gece Test Lab, ödünç telefonlar.
- **Türkçe moderasyon kalitesi** → rehberli ad kurucu, kara listeler, geçici görünürlük, kurucunun yönettiği insan kuyruğu.
- **Merak söndükten sonra elde tutma** → sabit sezon temposu, topluluk kapıları, ekip hafızası, gerçek gök olayları, ceza mekaniği yok; D30 ölçülür.
- **Politika değişimleri** (Play ücretleri ve alternatif faturalama 31 Ara 2026, PBL tarihleri, 2027 Android geliştirici doğrulaması, trader kuralları, Perspective API'nin kapanması) → resmî sayfalar aylık takip.
- **Ücretsiz katman şartlarına bağımlılık** (Cloudflare, Firebase) → OpenAPI sözleşmesi, taşınabilir SQL, Hono Node'da da çalışır, gecelik dışa aktarım.
- **Varlık kökeni** (yanlış lisanslı tarama, yapay zekâ görsellerinin zayıf telif durumu) → her dosya için provenance kaydı, yalnızca CC0/kamu malı, tek tek hak kontrolü.
