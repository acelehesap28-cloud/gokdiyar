# Gökdiyar Sanat Kitabı (v0.1)

> Bütün görsel üreticiler (shader'lar, tür parça üreticileri, yapım zamanı görsel istemleri) bu belgeye uyar. Değişiklik önce burada yapılır, sonra koda geçer.
> Durum: **taslak, kurucu onayı bekleniyor** (bkz. en alttaki "Onay" bölümü).

## 1. Tek cümlelik tarz

Bir saha kâşifinin defteri: soğuk preslenmiş kâğıda suluboya yıkamalar, üstünde sepya mürekkep çizgi ve el yazısı notlar. 2.5D, 3D model yok, insan yüzü yok. Işık gerçek gökyüzünden gelir; renk pigmentten, beyaz kâğıttan gelir (suluboyada beyaz boya yoktur, beyaz "boyanmamış kâğıt"tır).

## 2. Palet (22 pigment)

Her pigmentin bir rolü var. Ekranda bu listede olmayan renk kullanılmaz; ara tonlar yalnızca yoğunlukla (su miktarı) elde edilir.

| # | Pigment (TR) | Hex | Rol |
|---|---|---|---|
| 1 | Soğuk Pres Kâğıt | `#F1F0EA` | Zemin; bütün "beyazlar" |
| 2 | Prusya Mavisi | `#1F3A5F` | Derin okyanus, gece gölgesi |
| 3 | Gök Mavisi (Seruleum) | `#4A8FB8` | Sığ deniz, atmosfer halesi |
| 4 | Ultramarin | `#3550A0` | Granülasyonlu gökler, su |
| 5 | İndantren Lacivert | `#232A4D` | Gece yarımküresi |
| 6 | Payne Grisi | `#3D4650` | Gölge, kenar çizgisi |
| 7 | Sepya Mürekkep | `#3B2A20` | Bütün çizgiler ve el yazısı |
| 8 | Ham Siena | `#C98A4B` | Kuru kara, kum |
| 9 | Yanık Siena | `#8E4A2C` | Dağ, kaya, kabuk |
| 10 | Sarı Okr | `#C9A24A` | Bozkır, kurumuş ot |
| 11 | Yeni Gamboj | `#E2B13C` | **Güneş Kehribarı**, gün ışığı vurgusu |
| 12 | Kinakridon Gül | `#B8456A` | Çiçek, canlı vurgu (az) |
| 13 | Perilen Bordo | `#6E2E3A` | Koyu canlı dokusu |
| 14 | Sap Yeşili | `#6F8F3A` | Ilıman bitki örtüsü |
| 15 | Perilen Yeşili | `#2F4A3A` | Orman, koyu yaprak |
| 16 | Viridyan | `#3E8C7A` | Nemli bölge, yosun |
| 17 | Lavanta Sis | `#A9A7C6` | **Sis Gümüşü** |
| 18 | Ay Gümüşü | `#C9CDD2` | Bulut gölgesi, metal |
| 19 | Kobalt Turkuaz | `#3FA3A6` | **Yağmur Camı** |
| 20 | Ametist | `#6B5B95` | **Yıldız Tuzu**, gece canlıları |
| 21 | Buz Mavisi | `#CFE3EA` | **Ayaz Kuvarsı**, kutup |
| 22 | Kadmiyum Kırmızısı Açık | `#D2553F` | **Rüzgâr İpliği**; ekranda en fazla bir vurgu |

Malzeme renkleri: Sis Gümüşü 17, Yağmur Camı 19, Güneş Kehribarı 11, Ayaz Kuvarsı 21, Rüzgâr İpliği 22, Yıldız Tuzu 20.

Arayüz metni: mürekkep 7 kâğıt 1 üzerinde (kontrast ≈ 13:1). Uyarı/hata için 22 değil 13 kullanılır (kırmızı yalnızca malzemeye ayrılmıştır).

## 3. Boya modeli (shader'ların uyduğu kurallar)

1. **Çıkarımlı karışım.** Renk = kâğıt × exp(−soğurma × yoğunluk). Katmanlar üst üste bindikçe koyulaşır, asla açılmaz. Beyaz ancak boyanmamış alanla elde edilir (bulutlar, parlamalar).
2. **Kenar koyulaşması.** Her yıkamanın kenarı içinden %40–80 daha yoğundur (pigment kuruyan kenarda birikir).
3. **Düzensiz akış.** Bir yıkamanın içinde yoğunluk ±%25 dalgalanır (düşük frekanslı gürültü); düz renk alanı yasak.
4. **Granülasyon.** Ultramarin, seruleum, yanık siena ve Payne grisi tanecikli çöker (yüksek frekanslı gürültü, ±%20); diğerleri pürüzsüz.
5. **Titrek kenar.** Hiçbir sınır geometrik değildir: kenarlar 1–3 px gürültüyle kaydırılır; küre siluetinin bile yarıçapı ±%3 dalgalanır.
6. **Kâğıt her yerde görünür.** Kâğıt dokusu (lif + preste kalan pürüz) boyalı alanların da üstünde çarpımsal olarak %4–6 görünür.
7. **Gece = lacivert yıkama**, siyah değil. Gündüz–gece sınırı (terminatör) yumuşak, titrek bir sulu geçiştir.
8. **Animasyon yavaştır.** Hiçbir şey zıplamaz; bulut ve kıvılcım gibi hareketler sakin, sürekli. `prefers-reduced-motion` açıkken durağan kare.

## 4. Çizgi

- Tek mürekkep: Sepya (7). Siyah yok.
- Kalınlıklar (1080 px genişlikli ekranda): ana kontur 2,2 px; iç detay 1,4 px; tarama ve noktalama 0,9 px; etiket oku 1,0 px.
- Çizgi uçları yuvarlak; çizginin yoğunluğu boyunca ±%15 dalgalanır (dolmakalem hissi).
- Gölge çizgiyle değil yıkamayla verilir; tarama yalnızca kabuk/kaya gibi dokularda.

## 5. Kâğıt türleri

| Kullanım | Kâğıt | Doku |
|---|---|---|
| Küre, harita, kamp | Soğuk pres 300 g | Orta pürüz, belirgin lif |
| Tür levhaları | Sıcak pres | İnce, pürüzsüz; çizgi netliği için |
| Mektuplar | Defter kâğıdı | Hafif çizgi izi, kenarda nem lekesi |

Faz 0'da kâğıtlar tamamen prosedüreldir (dış doku dosyası yok). Sonra CC0 taramalar (ambientCG, Poly Haven) eklenebilir; eklenen her dosya `provenance.yaml`'a girer.

## 6. Tipografi

Bütün fontlar SIL Open Font License (OFL) altındadır ve Türkçe karakterleri (ğ Ğ ş Ş ı İ ç Ç ö Ö ü Ü) destekler.

| Rol | Font | Not |
|---|---|---|
| Kitap metni, levha başlıkları | **Alegreya** | Takvim/almanak havası; Türkçe tam |
| Selin'in el yazısı | **Caveat** | Mektup ve not; büyük boyutta kullanılır |
| Katalog numarası, ölçek, sayılar | **IBM Plex Mono** | Rakamlar hizalı |
| "Okunaklı" seçeneği (erişilebilirlik) | Alegreya | El yazısı yerine kullanıcı seçerse |

Diğer üç ekip üyesinin el yazısı fontları (Amara, Mateo, Lin) Faz 2'de seçilir; aynı OFL + Türkçe kuralı geçerlidir. Büyük harf dönüşümü yalnızca `tr` yerel ayarıyla yapılır (i → İ).

## 7. Tür levhası dizilimi (kompozisyon grameri)

```
┌──────────────────────────────┐
│ Lev. 7          Sis Kıyısı   │  ← üst bilgi: levha no (Plex Mono) + bölge
│                              │
│        [ canlı, levhanın     │  ← canlı levhanın %55–65'i, optik merkez
│          üst 2/3'ünde ]      │     hafif yukarıda; kenarlardan ≥ %8 boşluk
│   ①──                        │  ← en fazla 3 numaralı etiket oku
│                    ──②       │
│  ├────┤ 5 cm                 │  ← ölçek çubuğu, sol alt
│ Nebulomedusa argentea        │  ← Latince ad (italik Alegreya)
│ Gümüş Sis Medüzü             │  ← Türkçe ad (kâşifin verdiği)
│ Keşfeden: —  · Sis, 06:40    │  ← keşif kaydı: kâşif, hava, saat
└──────────────────────────────┘
```

- Canlı her zaman profilden ya da 3/4 açıdan; simetri ekseni hafif eğik (2–6°).
- Arka plan boş kâğıt; en fazla bir yumuşak zemin lekesi.
- Renkler: bir ana pigment + bir yardımcı + mürekkep. Üçten fazla pigment yok.

## 8. Yasaklar

- **İnsan yüzü çizilmez.** Ekip üyeleri yalnızca el yazısı, eşya, siluet ve eskizle görünür (yüzü olmayan sırttan siluet serbest).
- Gerçek kişi, marka, logo, bayrak çizilmez.
- Siyah (#000) ve saf beyaz (#FFF) kullanılmaz.
- Neon, parlama (bloom), metalik gradyan, cam efekti yok.
- Yapay zekâ görselleri yalnızca parça sayfası, arazi levhası ve kâğıt/yıkama dokusu için; asla tam canlı ya da ekip görseli değil.

## 9. Onay

- Örnek sayfa: `prototypes/style-samples/index.html` (küre, tür levhası, mektup). Telefonda görmek için özel bağlantı: https://claude.ai/artifact/3LEPZskXnbrcKKboecHLiA (v0.1, 7 Aralık 2026).
- v0.1 (kâğıt üstüne suluboya defter): kurucu reddetti, 7 Aralık 2026 — "tarz çok basit oldu, harbi göze güzel gelecek bir şey istiyorum".
- v2 (3 tarz: Işıltı / Altın Saat / Yağlı Boya): https://claude.ai/artifact/HbuACHZ218QRr5XfYGHuGm — kurucu: "1 ve 2 yi harmanla, çok daha gerçekçi, daha iyisini yap".
- v3 "Harman" (fizik tabanlı atmosfer, ışıklı 2.5D dağ katmanları, yansımalı göl, Işıltı ışıkları + Altın Saat katmanları): https://claude.ai/artifact/AG53Xcdqo1a1Qay7QP3aei — kurucu kararı bekleniyor. Onaydan sonra bu kitap v3 tarzına göre yeniden yazılacak.
- v4 "Canlı Tablo" (FLUX.2 [dev] ile ana resim + FLUX.2 [klein] ile tutarlı şafak/öğlen/gece/yağmur hâlleri; üstünde canlı shader: saat geçişi, süzülen medüzler, ışıldayan göl, sis, ateş, yıldızlar): https://claude.ai/artifact/UhcMHGYw8WQdqPqnxdSAuQ — kurucu kararı bekleniyor. Kurucu "sana bıraktım, izin sınırsız" dedi; yön yapay zekâ ile boyanmış sahneler + kodla canlı ışık.
