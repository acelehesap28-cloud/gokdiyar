# Gökdiyar Sanat Kitabı (v1.0)

> Bütün görsel üretim (yapım zamanı yapay zekâ görselleri, shader'lar, arayüz) bu belgeye uyar. Değişiklik önce burada yapılır, sonra koda geçer.
> Durum: **onaylandı** — 7 Aralık 2026 (bkz. §9).

## 1. Tek cümlelik tarz

**Canlı tablo:** gerçekçi ışıkla boyanmış, masalsı bir dünya. Her sahne ressam elinden çıkmış gibi tek bir sinematik resimdir; gerçek saat ve hava sahnenin hâlini değiştirir; kod onu canlandırır (yüzen medüzler, akan bulut, dalgalanan su, dans eden alev, derinlikle hafif dönen kamera).

- Gerçekçi: fiziksel ışık, hava perspektifi, yansımalar, doğru gölge, dokulu malzeme (kaya, kar, çam, kanvas, su).
- Masalsı: biyolüminesan gök canlıları, kutup ışıkları, ışık tozu, sıcak kamp ışığı, sihirli ama inandırıcı renkler.
- 2.5D: 3D model yok; boyanmış katmanlar + derinlik haritası + shader.

## 2. Sahne üretim hattı (yapım zamanı)

1. **Ana resim:** `@cf/black-forest-labs/flux-2-dev` (Cloudflare Workers AI, ücretsiz katman), 768×1344 dikey, sabit tohum. İstem: sahne tarifi + "Photorealistic light with a magical dreamlike atmosphere, rich color, highly detailed. No people, no text."
2. **Saat ve hava hâlleri:** aynı ana resimden `flux-2-klein-9b` düzenlemesiyle, kompozisyon korunarak: gece, şafak, öğlen, gün batımı (ana resim), yağmur. İstem "Edit this exact scene, keep the composition … in the same places." ile başlar.
3. **Temiz plaka:** her hâlin hareketli canlılar çıkarılmış kopyası.
4. **Maskeler ve derinlik:** klein ile siyah-beyaz maske (canlılar; gök+göl) ve gri tonlu derinlik haritası; tarayıcıda tek RGBA dokusuna paketlenir (R canlı, G gök, B göl, A derinlik).
5. **Kontrol:** her resim gözle kontrol edilir; hizası kayan, yazı/imza/insan içeren, yanlış saatli (ör. gündüz yıldızlı) resim yeniden üretilir.
6. **Kayıt:** her dosya `provenance.yaml`'a model, tohum ve istem betiğiyle girer. Üretim betiği: `prototypes/style-v4/gen.js` (anahtar `.dev.vars` / GitHub Secret `CF_AI_TOKEN`).

## 3. Hareket kuralları (shader)

- Saat geçişleri yumuşak: gece → şafak (05:00–06:45) → öğlen (06:45–09:30) → gün batımı (15:00–17:00) → gece (17:36–19:24).
- Kamera: derinlik paralaksı, en fazla ±%2 kayma; dokunma/eğim takip eder, boşta yavaş salınır.
- Canlılar: ayrı katman; yavaş süzülme (10–20 sn döngüler), kubbe nabzı ~4 sn, kollar aşağı doğru artan dalga; geceleri ışık tozu bırakır.
- Gök: bulutlar yavaş akar ve biçim değiştirir; gece kutup ışıkları dalgalanır, yıldızlar göz kırpar.
- Su: akan dalgacık, ışık parıltısı; yağmurda halkalar.
- Ateş: yukarı yalayan alev, titreyen ışık, kıvılcım, yükselen duman. Çadır içi ışık "nefes alır".
- Hiçbir şey zıplamaz veya sarsılmaz; `prefers-reduced-motion` açıkken animasyon kullanıcı başlatana kadar durur.
- Performans: telefonda 60 fps hedef; düşerse çözünürlük kendiliğinden azalır (en az ×0,5).

## 4. Renk ve ışık

- Gece: lacivert-mor gök, canlılar camgöbeği ve mor; tek sıcak ışık kamp ateşi.
- Şafak: pembe-şeftali-lila, gölde gümüş sis.
- Öğlen: derin mavi gök, turkuaz göl, beyaz kar; doygunluk shader'da %10 kırpılır.
- Gün batımı: altın ışık, dağ arkasından ışık huzmeleri.
- Yağmur: kurşuni gök, ıslak parlak zemin, sıcak çadır ışığı.
- Malzeme renk kodları (arayüz rozetleri): Sis Gümüşü `#A9A7C6`, Yağmur Camı `#3FA3A6`, Güneş Kehribarı `#E2B13C`, Ayaz Kuvarsı `#CFE3EA`, Rüzgâr İpliği `#D2553F`, Yıldız Tuzu `#6B5B95`.

## 5. Arayüz katmanı

- Karanlık cam kartlar (bulanık arka plan), sahnenin üstünde az ve küçük; sahnenin ana öğelerini (canlılar, kamp, ateş) örtmez.
- Fontlar (SIL OFL, Türkçe tam): **Fraunces** (başlık, saat), **Manrope** (arayüz), **Caveat** (ekip el yazısı). Yayından önce kendi sunucumuzdan sunulur.
- Saat, yer ve hava üst köşelerde; mektup şeridi altta tek satır.

## 6. Kompozisyon

- Dikey 9:16; ufuk ekranın ortasının biraz altında; üst üçte bir gök ve canlılar, orta dağlar ve göl, alt kamp.
- Ön planda koyu çerçeve öğesi (çam, kaya) derinlik verir.
- Alt %8 karanlık zemin: arayüz şeridine ayrılır.

## 7. Tür levhaları ve diğer sahneler

Aynı hat: önce ana resim, sonra hâller, sonra maske/derinlik. Tür levhaları gerçekçi ışıkla, "doğa belgeseli + masal" tonunda; yakın plan, sığ alan derinliği.

## 8. Yasaklar

- İnsan yüzü yok; ekip üyeleri yalnızca siluet, eşya, el yazısı.
- Gerçek kişi, marka, logo, bayrak, okunabilir yazı/imza yok (üretilen resimdeki imza benzeri izler kırpılır).
- Neon "oyun" efekti, aşırı parlama, sert renk geçişi yok; parlama doğal ışık kaynaklarından gelir.

## 9. Onay

- v0.1 kâğıt üstü suluboya defter — reddedildi ("tarz çok basit oldu").
- v2 üç prosedürel tarz — kurucu: "1 ve 2'yi harmanla, çok daha gerçekçi".
- v3 fizik tabanlı prosedürel — reddedildi ("daha gerçekçi ve masalsı, ikisi birden").
- v4 yapay zekâ ile boyanmış canlı tablo — **Onay: 7 Aralık 2026** ("usta çok iyi oldu"); tek istek daha zengin animasyon.
- v5 katmanlı animasyon (ayrı canlı katmanı, derinlik paralaksı, akan gök/su, alev, duman, kuş, ateş böceği): https://claude.ai/artifact/UhcMHGYw8WQdqPqnxdSAuQ
