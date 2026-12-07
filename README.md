# Gökdiyar (çalışma adı)

Gerçek gökyüzünün, yapay zekâ keşif ekibinin gökyüzü olduğu Android oyun-dünyası. Şehrinin havası malzeme üretir, dünyanın dört bir yanındaki insanlarla takas edilir; ekibin hiç görülmemiş bir gezegeni keşfeder, ilk bulduğun her şeye sen ad verirsin. Ekonomi ve hikâye eşit derinlikte.

## Belgeler

| Belge | İçerik |
|---|---|
| [docs/design/00-onayli-plan.md](docs/design/00-onayli-plan.md) | **Onaylı plan** (bağlayıcı): ürün, mimari, kapsam, yol haritası, doğrulama, kararlar |
| [docs/design/01-juri-karari.md](docs/design/01-juri-karari.md) | Jüri kararı ve bütünleşik tasarım (İngilizce, ayrıntılı) |
| [docs/design/02-mimari-kod-oncelikli.md](docs/design/02-mimari-kod-oncelikli.md) | Kod öncelikli mimari belgesi (Flutter + Cloudflare) |
| [docs/design/03-mimari-motor-oncelikli.md](docs/design/03-mimari-motor-oncelikli.md) | Motor öncelikli mimari belgesi (Godot, yedek plan) |
| [docs/design/04-oyun-sistemleri.md](docs/design/04-oyun-sistemleri.md) | Ekonomi ve hikâye şartnamesi |
| [docs/research/](docs/research/) | Araştırma geçmişi (dert araştırması, konsept turu, ham çıktılar) |

## Teknoloji

Flutter (Android önce) · Cloudflare Workers ücretsiz plan (TypeScript, Hono, Durable Objects, D1) · Firebase Spark (Auth, App Check, FCM, Crashlytics). Aylık maliyet: sıfır.

## Durum

Faz 0 — Temeller. Planlanan klasör yapısı: `apps/`, `packages/`, `server/`, `content/`, `docs/`.
