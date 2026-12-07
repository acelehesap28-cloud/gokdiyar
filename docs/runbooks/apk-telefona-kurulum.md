# Gökdiyar'ı telefona kurma (APK)

Her kod gönderiminde GitHub uygulamayı bulutta derler ve imzalar. Sen sadece indirip kurarsın.

## 1. İndir

1. Telefonda tarayıcıyla **github.com**'a `acelehesap28-cloud` hesabınla gir.
2. Şu adrese git: **https://github.com/gokdiyar-studio/gokdiyar/actions/workflows/app.yml**
3. En üstteki yeşil tikli (✓) satıra dokun.
4. Sayfanın en altında **Artifacts** bölümünde `gokdiyar-apk-…` dosyasına dokun. Bir `.zip` iner (~43 MB).

## 2. Aç

1. **Dosyalar** uygulamasında **İndirilenler**'e git, zip dosyasına dokun, **Çıkart**'a bas.
2. İçinden çıkan dosyalardan **`app-arm64-v8a-release.apk`** olanı seç. (Diğer ikisi eski ve emülatör telefonlar için.)

## 3. Kur

1. APK'ya dokun. "Bilinmeyen uygulamalar" uyarısı çıkarsa **Ayarlar → Bu kaynağa izin ver**'i aç, geri dön.
2. **Yükle**'ye bas. Play Protect "bilinmeyen geliştirici" uyarısı verirse **Yine de yükle** de. (Uygulama henüz Play'de değil; bu normal.)
3. **Gökdiyar**'ı aç.

## 4. Bana bildir

Sahne açıldıktan sonra 10–20 saniye bekle. Ekranın altındaki küçük yazı şuna benzer:

`58 fps · 17.2 ms · high · Impeller`

- Bu satırın **ekran görüntüsünü** sohbete at (ses tuşu + güç tuşu).
- Telefonunun **marka ve modelini** yaz.
- "Açık / Sis / Yağmur" düğmelerine bas; sahnenin değiştiğini gör.

Bu bilgiler Faz 0 kapısının (G0) ölçümleridir: telefonunda en az 50–60 fps hedefliyoruz.

## Sorun olursa

- "Uygulama yüklenmedi": eski bir sürüm varsa önce onu kaldır, tekrar dene.
- Siyah ekran ya da sadece durağan resim: yazının sonundaki kelimeyi (`low`, `Skia` vb.) bana yaz; bu bilgi önemli.
