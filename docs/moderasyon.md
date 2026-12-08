# Moderasyon (kurucu)

Tür adlarını yalnızca sen denetlersin. Bu ekran senin kendi uygulamanda gizlidir. Sunucu, isteği atanın senin hesabın olduğunu her seferinde `ADMIN_UIDS` gizli değeriyle kontrol eder.

## Kendi uid'ini ekleme

1. Hesap kimliğini (uid) [Firebase konsolundan](https://console.firebase.google.com) oku: projemiz → **Authentication** → **Users** → senin satırındaki **User UID**. Ayarlar ekranındaki "Hesap kodu" uid değildir; işe yaramaz.
2. Bilgisayarda `server` klasöründe şunu çalıştır:
   ```
   npx wrangler secret put ADMIN_UIDS
   ```
3. İstendiğinde uid'ini yapıştır. Birden çok uid gerekirse virgülle ayır: `uid1,uid2`.
4. Değer boşsa ya da hiç girilmemişse **kimse** moderatör olamaz. Sunucu bu durumda kapıyı kapalı tutar.

Uid'ini sohbete, loglara ya da depoya yazma. Değeri yalnızca bu komut alır.

## Kuyrukta ne görünür

- **Bekleyen adlar:** oyuncuların serbest yazdığı adlar. Sen onaylayana kadar yalnızca öneren kişi görür. Diğerleri yedek adı görür.
- **Gizlenen adlar:** üç ayrı oyuncunun şikâyet ettiği adlar. Sen karar verene kadar herkes yedek adı görür.
- **Şikâyet edilen onaylı adlar:** rehberli adlar ve önceden onayladığın adlar da şikâyet alabilir.
- **Şikâyet edilen levhalar:** bir tür resmine yapılan şikâyetler.

Kuyruk en eski kayıttan başlar ve en çok 50 ad ile 50 levha gösterir.

## Kararlar

- **Onayla:** ad herkese görünür. Eski şikâyetler kapanır. 48 saatlik şikâyet süresi yeniden başlamaz; ilk onaydan sayılır. Şikâyet almış bir adı onayladıysan, yeni şikâyetler onu kuyruğa getirir ama artık gizlemez.
- **Reddet:** herkes yedek adı görür. Öneren kişi kâşif olarak kalır ve **bir kez daha** ad önerebilir. İkinci ret de olursa tür yedek adla kalır.
- **Kapat:** levha şikâyetini inceledin ve levha kalıyor.

Aynı kararı iki kez vermek hiçbir şeyi değiştirmez. Reddedilmiş bir adı sonradan onaylayamazsın. Öneren kişi yeni bir ad önerir.

Her karar, gerekçe koduyla birlikte kaydedilir (`moderation_log`). Bu kayıt, AB Dijital Hizmetler Yasası'nın istediği gerekçe beyanıdır. Kayıtta senin kimliğin tutulmaz.

## Gerekçe kodları

| Kod | Ne zaman |
|---|---|
| `ok` | Sorun yok. Onaylarken ve levha şikâyetini kapatırken bunu seç. |
| `profanity` | Küfür, hakaret, kaba söz. Gizlenmiş ya da harfleri değiştirilmiş biçimleri de buna girer. |
| `real_person` | Gerçek bir kişinin adı ya da ona gönderme. |
| `brand` | Marka, ürün ya da şirket adı. |
| `politics_religion` | Siyasi parti, siyasetçi, slogan ya da dini terim. |
| `sexual` | Cinsel içerik ya da ima. |
| `drugs_gambling` | Uyuşturucu, alkol markası, kumar ya da bahis. |
| `impersonation` | Oyunu, ekibi ya da resmi bir kurumu taklit eden ad. |
| `unsuitable` | Yukarıdakilere girmeyen ama yine de uygun olmayan ad. Örneğin anlamsız tuş dizisi ya da reklam. |

## Değişmez kural

Oyuncu adlarını **hiçbir yapay zekâ aracına yapıştırma**. ChatGPT, Claude, çeviri araçları ve benzerleri buna dahildir. Adları kendin oku ve kendin karar ver. Adlar yalnızca veridir. Hiçbir yerde komut gibi kullanılmaz.
