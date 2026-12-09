// Typed view of GET /v1/sky (server/openapi.yaml, SkyResponse): the current
// weather type of each camp city, for the globe's sky echoes. Per city, never
// per player.

typedef _Json = Map<String, dynamic>;

class SkyCity {
  const SkyCity(this.id, this.lat, this.lon, this.type);
  final String id;
  final double lat, lon;

  /// fog | rain | heat | frost | wind | clear_night | none, or null when the feed failed.
  final String? type;
  factory SkyCity.fromJson(_Json j) =>
      SkyCity(j['id'] as String, (j['lat'] as num).toDouble(), (j['lon'] as num).toDouble(), j['type'] as String?);
}

class SkyNow {
  const SkyNow(this.at, this.cities);
  final int at;
  final List<SkyCity> cities;
  factory SkyNow.fromJson(_Json j) => SkyNow(
        (j['at'] as num).toInt(),
        [for (final c in j['cities'] as List) SkyCity.fromJson(c as _Json)],
      );
}
