// Typed view of POST /v1/sync (server/openapi.yaml, SyncResponse).
// Hand-written; test/fixtures/*.json are validated against the schema on the server side.

typedef Json = Map<String, dynamic>;

int _int(Object? v) => (v as num).toInt();
int? _intOrNull(Object? v) => v == null ? null : (v as num).toInt();
List<T> _list<T>(Object? v, T Function(Json) f) => [for (final e in (v as List? ?? const [])) f(e as Json)];

/// One amount of one asset (materials in milli-units, currencies in minor units).
class Grant {
  const Grant(this.asset, this.amount);
  final String asset;
  final int amount;
  factory Grant.fromJson(Json j) => Grant(j['asset'] as String, _int(j['amount']));
}

class City {
  const City(this.id, this.name);
  final String id;
  final String name;
  factory City.fromJson(Json j) => City(j['id'] as String, j['name'] as String);
}

class PlayerView {
  const PlayerView({this.city, this.packingUntil, this.relocationAvailableAt, this.accountCode, this.dayOnPlanet, this.campUtcOffsetMin});
  final int? dayOnPlanet;

  /// Camp city clock minus UTC, minutes (DST included); null until a city is chosen.
  final int? campUtcOffsetMin;
  final String? city;
  final int? packingUntil;
  final int? relocationAvailableAt;
  final String? accountCode;
  factory PlayerView.fromJson(Json j) => PlayerView(
        city: j['city'] as String?,
        packingUntil: _intOrNull(j['packingUntil']),
        relocationAvailableAt: _intOrNull(j['relocationAvailableAt']),
        accountCode: j['accountCode'] as String?,
        dayOnPlanet: _intOrNull(j['dayOnPlanet']),
        campUtcOffsetMin: _intOrNull(j['campUtcOffsetMin']),
      );
}

class Jars {
  const Jars(this.from, this.to, this.grants, this.witnessedNow);
  final int from, to;
  final List<Grant> grants;
  final bool witnessedNow;
  factory Jars.fromJson(Json j) => Jars(_int(j['from']), _int(j['to']), _list(j['grants'], Grant.fromJson), j['witnessedNow'] as bool);
}

class Draw {
  const Draw(this.available, this.day, this.grants);
  final bool available;
  final String? day;
  final List<Grant> grants;
  factory Draw.fromJson(Json j) => Draw(j['available'] as bool, j['day'] as String?, _list(j['grants'], Grant.fromJson));
}

class SkyWindow {
  const SkyWindow(this.type, this.start, this.end);
  final String type;
  final int start, end;
  factory SkyWindow.fromJson(Json j) => SkyWindow(j['type'] as String, _int(j['start']), _int(j['end']));
}

class WeatherView {
  const WeatherView(this.current, this.windows);
  final String? current;
  final List<SkyWindow> windows;
  factory WeatherView.fromJson(Json j) => WeatherView(j['current'] as String?, _list(j['windows'], SkyWindow.fromJson));
}

class FogView {
  const FogView(this.protectedMilli, this.tarnishingMilli, this.nextTarnishAt);
  final int protectedMilli, tarnishingMilli;
  final int? nextTarnishAt;
  factory FogView.fromJson(Json j) => FogView(_int(j['protectedMilli']), _int(j['tarnishingMilli']), _intOrNull(j['nextTarnishAt']));
}

class Craft {
  const Craft(this.id, this.recipe, this.readyAt);
  final String id, recipe;
  final int readyAt;
  factory Craft.fromJson(Json j) => Craft(j['id'] as String, j['recipe'] as String, _int(j['readyAt']));
}

class Survey {
  const Survey(this.id, this.category);
  final String id, category;
  factory Survey.fromJson(Json j) => Survey(j['id'] as String, j['category'] as String);
}

class PatronQuote {
  const PatronQuote(this.id, this.currency, this.quotes, this.salesLeftToday);
  final String id, currency;
  final Map<String, int> quotes;
  final int salesLeftToday;
  factory PatronQuote.fromJson(Json j) => PatronQuote(
        j['id'] as String,
        j['currency'] as String,
        {for (final e in (j['quotes'] as Json).entries) e.key: _int(e.value)},
        _int(j['salesLeftToday']),
      );
}

/// This local day's harvest and whether the Steady Draw was taken (for letters).
class Today {
  const Today(this.harvested, this.drew);
  final List<Grant> harvested;
  final bool drew;
  factory Today.fromJson(Json? j) => j == null ? const Today([], false) : Today(_list(j['harvested'], Grant.fromJson), j['drew'] as bool? ?? false);
}

class SyncState {
  const SyncState({
    required this.serverTime,
    required this.attribution,
    required this.cities,
    required this.player,
    required this.balances,
    required this.jars,
    required this.draw,
    required this.weather,
    required this.fog,
    required this.crafts,
    required this.surveys,
    required this.patrons,
    this.forecast = const [],
    this.today = const Today([], false),
  });

  /// Next classified forecast hours (type per hour start).
  final List<SkyWindow> forecast;
  final Today today;

  final int serverTime;
  final String attribution;
  final List<City> cities;
  final PlayerView player;
  final Map<String, int> balances;
  final Jars? jars;
  final Draw draw;
  final WeatherView weather;
  final FogView fog;
  final List<Craft> crafts;
  final List<Survey> surveys;
  final List<PatronQuote> patrons;

  factory SyncState.fromJson(Json j) => SyncState(
        serverTime: _int(j['serverTime']),
        attribution: j['attribution'] as String,
        cities: _list(j['cities'], City.fromJson),
        player: PlayerView.fromJson(j['player'] as Json),
        balances: {for (final e in (j['balances'] as Json).entries) e.key: _int(e.value)},
        jars: j['jars'] == null ? null : Jars.fromJson(j['jars'] as Json),
        draw: Draw.fromJson(j['draw'] as Json),
        weather: WeatherView.fromJson(j['weather'] as Json),
        fog: FogView.fromJson(j['fog'] as Json),
        crafts: _list(j['crafts'], Craft.fromJson),
        surveys: _list(j['surveys'], Survey.fromJson),
        patrons: _list(j['patrons'], PatronQuote.fromJson),
        forecast: [for (final h in (j['forecast'] as List? ?? const [])) SkyWindow((h as Json)['type'] as String, _int(h['start']), _int(h['start']) + 3600000)],
        today: Today.fromJson(j['today'] as Json?),
      );
}
