# Firebase — Android kurulumu (Faz 1B)

Proje: `gokdiyar-9b365` (ücretsiz Spark).

## Yapıldı (8 Ara 2026, kurucunun onayıyla)
- ✅ Misafir girişi (Anonymous) açık — Authentication → Sign-in method.
- ✅ Android uygulaması kaydedildi: paket `com.gokdiyar.gokdiyar`, takma ad "Gokdiyar Android".
  - Firebase uygulama kimliği (sunucuda `ALLOWED_APP_IDS`): `1:423665555857:android:50331c5f84ba8338eb6230`
  - Yükleme anahtarının SHA-256 parmak izi eklendi (`d1:91:77:…:72:7b`).
- ✅ `google-services.json` → GitHub gizli ayarı `GOOGLE_SERVICES_JSON_BASE64` (dosyanın kopyası kurucunun İndirilenler klasöründe).
- ✅ App Check hata ayıklama belirteci üretildi → GitHub gizli ayarı `APPCHECK_DEBUG_TOKEN`; kopyası `Belgeler\gokdiyar-imza-anahtari\appcheck-debug-token.txt`.

## Kurucunun yapacağı (1 dk)
1. Firebase konsolu → **App Check** → **Apps** → "Gokdiyar Android" satırındaki **⋮** → **Manage debug tokens** → **Add debug token**.
2. Ad: `tester-1`. Değer: `appcheck-debug-token.txt` dosyasındaki satır. **Save**.
3. **Enforce** düğmelerine basma: App Check'i sunucu kendisi denetliyor; Authentication için zorunlu yapılırsa misafir girişi bozulur.

## Notlar
- Belirteç yalnız `gokdiyar-TESTER-*` APK'larına gömülür; mağaza sürümünde yoktur (CI denetler).
- Sızarsa: konsoldan sil, Claude yenisini üretir ve gizli ayarı değiştirir.
- Play Integrity sağlayıcısı Play Console bağlantısı ister → Faz 1F.
