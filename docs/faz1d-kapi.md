# Faz 1D kapısı: telefonda keşif denemesi

Bu liste, Faz 1D'nin (keşif, levha, ad verme, Atlas, moderasyon) senin telefonunda gerçekten çalıştığını görmek için. Her adımı sırayla dene ve sonucu en alttaki tabloya yaz. Bir adım beklendiği gibi gitmezse ekran görüntüsü al; düzeltmeyi biz yaparız.

## Önce bunlar hazır olmalı

### 1. Levhaları onayla (bu olmadan deneme başlamaz)

- Her türün resmi (levhası) yapay zekâyla boyanır. Sen telefonda **kontak sayfasında** her tür için iki adaydan birini seçer ya da ikisini de reddedersin.
- Oyun **yalnızca senin onayladığın türleri** gösterir. Hiç tür onaylanmadıysa kampta "bir şey kıpırdıyor" kartı hiç çıkmaz ve Atlas boş kalır.
- Seçimini bitirince bize haber ver. Onaylı levhaları oyuna biz ekleriz, sunucuyu güncelleriz ve sana yeni bir test APK'sı göndeririz.
- Yeni APK'yı kur ([kurulum rehberi](runbooks/apk-telefona-kurulum.md)). Eski APK'da onaylı türün levhası henüz yoksa, o tür resim yerine **kâğıt bir kart** olarak görünür: üzerinde yalnızca türün yaşadığı yer yazar. Bu bir hata değildir; yeni APK'yla levha gelir.
- Atlas'ta **henüz bulmadığın** türler hep boş kâğıt kart olarak durur: resim yok, ad yok, yalnızca "N kâşif buldu" yazar. Bu da tasarım gereği böyledir.

### 2. Moderasyon ekranını kendine aç

Moderasyon ekranı (kampın üst köşesindeki **kalkan** simgesi) yalnızca sunucuya kayıtlı moderatörde görünür. Kayıt, `ADMIN_UIDS` adlı gizli bir ayarla yapılır. Bu ayar boşsa kimse moderatör olamaz ve kalkan simgesi hiç çıkmaz.

- Bunun için senin hesabının kimliği (**uid**) gerekir.
- Dikkat: Ayarlar ekranındaki **"Hesap kodu"** uid değildir. O kod web'den hesap silmek içindir; `ADMIN_UIDS` için işe yaramaz.
- Uid'ini bulmanın yolu: [Firebase konsolu](https://console.firebase.google.com) → projemiz → **Authentication** → **Users**. Listede uygulamayı ilk açtığın günün tarihini taşıyan satırdaki **User UID** senindir. Emin olamazsan bize söyle, birlikte buluruz.
- Uid'i sohbete yazma. Ayarı biz ya da sen [moderasyon rehberindeki](moderasyon.md) komutla girersiniz; değeri yalnızca o komut alır.
- Ayar girildikten sonra uygulamayı kapatıp aç. Kalkan simgesi görünmelidir.

### 3. İkinci bir test hesabı

Bazı adımlar ikinci bir oyuncu ister. Bunun için **ikinci bir telefon** gerekir; bir aile üyesinin telefonu da olur. Test APK'sını oraya da kur.

Kendi telefonunda uygulama verilerini silerek ikinci hesap açma. Senin hesabın anonimdir; veri silinince kaybolur ve moderatör hesabın da gider.

### Bilmen gerekenler

- Her oyuncu **günde bir kez** keşif yapar (kampın yerel gününe göre). Ertesi gün yeniden "kıpırdıyor" çıkar.
- Hangi türün çıkacağı o günün havasına ve kampın şehrine bağlıdır. Sis, yağmur ya da açık gece gördüysen o havanın türleri çıkar; sakin bir günde sık görülen bir tür çıkar.
- Önce henüz bulmadığın türler çıkar. Bu yüzden bazı adımlar (özellikle 4 ve 7) birkaç gün sürebilir. Bu normaldir.

## Deneme adımları

Kısaltmalar: **A** senin telefonun (moderatör hesabı), **B** ikinci telefon.

1. **Kıpırtı.** A'da kampı aç. "Kampın çevresi" kartında "Kampın çevresinde bir şey kıpırdıyor." yazmalı. Havaya göre "Sisin içinde…", "Yağmurun altında…" ya da "Açık gecede bir şey ışıldıyor." da olabilir. **Bak**'a dokun.
2. **Levha.** Levha sisin içinden yavaşça belirmeli ve sonra hafifçe "nefes almaya" devam etmeli, yani durgun bir resim gibi kalmamalı. Altında türün nadirliği tek sözcükle yazar: sık, seyrek ya da nadir.
3. **İlk sen buldun.** "Bunu ilk bulan sensin." ve "Onu ilk sen buldun. Bir ad vermek ister misin?" çıkmalı. **Ad ver** → **Rehberli** sekmesi → beş sözcükten birini seç → **Bu adı ver**. "Artık adı …" yazmalı. Kampın üstündeki **kitap** simgesiyle Atlas'ı aç: ad hemen orada görünmeli.
4. **Serbest ad bekler.** B'de, henüz kimsenin bulmadığı bir türü bul (A'nın bulduğu tür çıkarsa ertesi günü bekle). **Ad ver** → **Kendi adım** sekmesi → bir ad yaz → "Ad kurallarını okudum" kutusunu işaretle → **Bu adı ver**. B'de "Adın inceleniyor…" yazmalı. A bu türü bulduğunda, adın yerinde **geçici ad** görmeli; B'nin yazdığı ad görünmemeli.
5. **Onayla.** A'da kalkan simgesi → **Moderasyon** → **Adlar**. B'nin adı "serbest · bekliyor" diye görünmeli. **Onayla**'ya dokun. Uygulamayı kapatıp aç: ad Atlas'ta herkes için görünmeli.
6. **Anketi sat, primi gör.** Keşif bir anket getirir. A'nın ilk bulduğu türün anketinde "İlk bulanlar primi: +%50" yazmalı. Satış düğmesi "Euro Akademisi'ne sat · …" ya da "Sterlin Cemiyeti'ne sat · …" diye fiyatı gösterir. Bitkiyi Akademi, hayvanı Cemiyet daha iyi değerlendirir. Satmadan önce bakiyeni not al, sat, sonra yeniden bak: bakiye **düğmede yazan fiyat kadar** artmalı. Prim bu fiyatın içindedir.
7. **Başkasının keşfi.** B, A'nın ilk bulduğu bir türü bulduğunda (bu birkaç gün sürebilir) Atlas'tan o türün sayfasını açsın. "İlk bulan: Kâşif XXXX" yazmalı. XXXX dört harf ya da rakamdır; A'nın gerçek adı ya da hesabı görünmez.
8. **Levhayı bildir.** B, bulduğu bir türün sayfasında **Levhayı bildir** → **Bildir**'e dokunsun. "Teşekkürler, bildirimin alındı." çıkmalı. A'da Moderasyon → **Levhalar** altında bu bildirim görünmeli. **Kapat** ile kapatabilirsin.
9. **Hesap silme.** B'de **Ayarlar** → **Hesabımı sil** → **Sil**. Sonra A'da, 4. adımda B'nin ilk bulduğu türün sayfasını aç: "İlk bulan: eski bir kâşif" yazmalı. Onayladığın ad yerinde kalmalı.
10. **Animasyonlar kapalı.** A'da telefonun **Ayarlar → Erişilebilirlik → Animasyonları kaldır** seçeneğini aç. Bir türün sayfasını ya da bugünkü keşfi aç: levha **durgun** olmalı; ne sisten belirme ne nefes alma olmalı. Denemeden sonra seçeneği eski haline getir.

## Sonuçlar

Denemeden sonra doldur. "Tamam" ya da kısaca ne olduğunu yaz.

| Adım | Tarih | Sonuç | Not / ekran görüntüsü |
|---|---|---|---|
| Hazırlık 1: levhalar onaylandı, yeni APK kuruldu | | | |
| Hazırlık 2: kalkan simgesi görünüyor | | | |
| 1. Kıpırtı ve Bak | | | |
| 2. Levha sisten belirip nefes alıyor | | | |
| 3. İlk sen buldun, rehberli ad Atlas'ta | | | |
| 4. Serbest ad bekliyor, başkası geçici adı görüyor | | | |
| 5. Moderasyondan onay, ad Atlas'ta | | | |
| 6. Satış fiyatı primi içeriyor | | | |
| 7. "İlk bulan: Kâşif XXXX" | | | |
| 8. Levha bildirimi moderasyonda | | | |
| 9. Silinen hesap "eski bir kâşif" | | | |
| 10. Animasyonlar kapalıyken levha durgun | | | |

## Düzeltmeler

Denemede çıkan sorunlar ve yapılan düzeltmeler buraya yazılacak.
