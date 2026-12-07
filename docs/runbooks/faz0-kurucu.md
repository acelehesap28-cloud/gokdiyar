# Faz 0 — Kurucunun yapacakları

Bu liste, Claude Code kod yazarken senin paralel yürüteceğin işler. Her maddenin yanına bitince ✅ koy. Takıldığın yerin ekran görüntüsünü sohbete at.

## Tamamlananlar (7 Aralık 2026)

- ✅ GitHub özel deposu: `gokdiyar-studio/gokdiyar`
- ✅ Firebase projesi (ücretsiz Spark): `gokdiyar-9b365` — misafir girişi ve Google ile giriş açık
- ✅ Cloudflare hesabı (ücretsiz Workers) — iki anahtar GitHub'ın gizli ayarlarında: sunucu yükleme (`CLOUDFLARE_API_TOKEN`) ve yapay zekâ görselleri (`CF_AI_TOKEN`)

## Senin yapacakların

1. **Google Play Console kişisel geliştirici hesabı** — 25 $ bir kerelik.
   - https://play.google.com/console/signup adresine git, Google hesabınla gir.
   - Hesap türü: **Kişisel**. Ön ödemeli olmayan bir banka/kredi kartıyla 25 $ öde.
   - Kimlik doğrulama (nüfus cüzdanı fotoğrafı) ve telefon doğrulaması isteyecek; Android telefonundan Play Console uygulamasıyla cihaz doğrulaması da gelebilir.
   - "Satıcı (trader) mısınız?" sorusuna **Hayır** de (lansman ücretsiz; satış yapınca adresin herkese açık olur).
   - Kartı, şifreyi ve kimlik bilgilerini ben giremem; bu adımlar sende. Takılırsan sekmeyi birlikte açarız.
2. **Test kullanıcıları listesi (20–25 kişi)** — Android telefonu olan, Gmail adresi olan arkadaş/aile. Google, yayından önce en az 12 kişinin 14 gün kesintisiz denemesini istiyor. Listeyi şimdilik kendinde tut; adları ve e-postaları bana gönderme, sadece sayıyı söyle.
3. **Marka araştırması (ücretsiz)** — "Gökdiyar" adı başkasında var mı:
   - TÜRKPATENT: https://www.turkpatent.gov.tr → Marka Araştırma
   - EUIPO: https://euipo.europa.eu/eSearch
   - WIPO: https://branddb.wipo.int
   - Sonucu bana "temiz" ya da "benzer var: …" diye yaz.
4. **MET Norway hava verisi şartları** — okuman yeterli, imza yok: https://api.met.no/doc/TermsOfService . Kısaca: kaynak gösterilecek ("Data from MET Norway"), istekler önbelleğe alınacak, kimlik belirten bir uygulama adı gönderilecek. Sunucu bunları zaten yapacak.
5. **Uygulamayı telefona kur** — `docs/runbooks/apk-telefona-kurulum.md` adımlarını izle ve ekranın altındaki fps satırının ekran görüntüsünü gönder.

6. **Düşük donanımlı telefonda bulut testi** (bilgisayar başındayken, 2 dk) — `docs/g0-sonuclari.md` → "Ölçüm nasıl yapılacak" 2. madde: Firebase Test Lab sayfasına APK dosyasını sürükle, ≈3 GB RAM ve Android 9–10 olan bir telefon seç, başlat; bitince FPS grafiğinin ekran görüntüsünü at.

## Bana haber vermen gerekenler

- Play Console hesabı açıldığında: "Play hesabı tamam".
- Test kullanıcısı sayısı.
- Marka araştırması sonucu.
