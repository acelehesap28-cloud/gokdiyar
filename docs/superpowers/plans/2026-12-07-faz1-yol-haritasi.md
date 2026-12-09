# Faz 1 — Dikey kesit: yol haritası

**Spec:** `docs/design/00-onayli-plan.md` §5.1 (bağlayıcı), ayrıntılar `docs/design/04-oyun-sistemleri.md`.
**Dal:** `faz1` (`faz0`'dan açıldı; `main`'e birleştirme kurucu onayıyla).
**G0 notu:** Kurucu 7 Ara 2026'da telefon/Test Lab ölçümlerini bu tur için erteledi ("ölçüme bu tur gerek yok"). Ölçümler 1B'nin ilk kurulabilir yapısıyla birlikte yapılır; fps kapısı tutmazsa §3 geri dönüş kuralı hâlâ geçerli.

§5.1 birbirinden bağımsız test edilebilen altı alt sisteme bölünür. Her biri ayrı bir uygulama planıdır, sırayla yazılır ve uygulanır (bir önceki bitmeden sonrakinin planı yazılmaz; böylece plan, gerçek arayüzlerden beslenir).

| # | Alt plan | §5.1 karşılığı | Bağımlı olduğu |
|---|---|---|---|
| 1A | **Gök hasadı ve ekonomi çekirdeği (sunucu)** — `2026-12-07-faz1a-gok-hasadi.md` | MET → pencereler → Gök Kavanozları → defter; Sabit Çekim; talep/satış; Sis Şişesi + kararma; 2 patron (S£, A€) talep eğrisiyle; şehir seçimi (yalnız küme kimliği); Faz 0'dan ertelenen 4 küçük bulgu | Faz 0 |
| 1B | Uygulama kabuğu: Firebase oturum (anonim) + App Check, `core_net` (sync/act, idempotency, çevrimdışı kuyruk), şehir seçimi, kavanoz/çekim/zanaat/satış ekranları, gizlilik bildirimi, uygulama içi + web hesap silme, Crashlytics, yerel bildirimler (≤2/gün, sessiz saat) | uygulama tarafı + operasyon maddeleri | 1A |
| 1C | Hikâye motoru: `tr_morph`, gramer genişletici, storylet çalışma zamanı, Selin TR+EN Şafak mektupları (~150 parça/dil), Kamp Ateşi v1, fuzz/lint CI | tek ekip üyesi Selin | 1B |
| 1D | Keşif: tür üreticisi (genom → parçalar), AI ile boyanmış canlı levha (art-bible §7), ad verme (rehberli + denetim kuyruğu), Atlas listesi ve tür sayfası, EconomyDO tabloları; D1'e taşıma MVP'de (ADR 0004); keşif → anket (survey) üretir ve 1A'nın patron satışına bağlanır | tür keşfi → levha → ad → Atlas | 1A, 1B |
| 1E | Küre + kamp haritası (127 karo), Düşük/Orta/Yüksek katman, canlı sahnenin haritaya bağlanması — kod tamam (dal `faz1e`), boyalı harita/küre resimleri kurucu onayı bekliyor; plan `2026-12-09-faz1e-kure-harita.md`, kapı `docs/faz1e-kapi.md` | Mistcoast küre + kamp | 1B |
| 1F | Dağıtım ve G1: App Distribution + Play internal track, kapalı test (15–25 kişi), Cloud projesinin Play'e bağlanması, Integrity kota artışı, G1 ölçümü | CI → App Distribution / Play; G1 | 1B–1E |

Kapalı test 1B'nin ilk kurulabilir yapısıyla başlar (plan §6), 1F beklenmez.
