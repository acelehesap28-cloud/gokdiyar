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
  const Survey(this.id, this.category, {this.speciesId, this.premiumBp = 0});
  final String id, category;

  /// The discovered species this survey describes; null for other sources.
  final String? speciesId;

  /// First-finder premium in basis points (5000 = +50 %), fixed when granted.
  final int premiumBp;
  factory Survey.fromJson(Json j) =>
      Survey(j['id'] as String, j['category'] as String, speciesId: j['speciesId'] as String?, premiumBp: _intOrNull(j['premiumBp']) ?? 0);
}

/// Today's discovery, once it was made.
class TodayFind {
  const TodayFind(this.speciesId, this.isNew, this.isFirst, this.surveyId);
  final String speciesId, surveyId;
  final bool isNew, isFirst;
  factory TodayFind.fromJson(Json j) => TodayFind(j['speciesId'] as String, j['isNew'] as bool, j['isFirst'] as bool, j['surveyId'] as String);
}

class DiscoveryState {
  const DiscoveryState(this.availableToday, this.today);

  /// A `discover` can be made now (camp set, none yet today, something to find).
  final bool availableToday;
  final TodayFind? today;
  factory DiscoveryState.fromJson(Json j) =>
      DiscoveryState(j['availableToday'] as bool, j['today'] == null ? null : TodayFind.fromJson(j['today'] as Json));
}

/// One approved species in the Atlas. A species the player has not found
/// carries only [finders]; the other fields stay null / false.
class AtlasEntry {
  const AtlasEntry({
    required this.id,
    required this.found,
    required this.finders,
    this.name,
    this.nameState,
    this.credit,
    this.handle,
    this.firstDay,
    this.myDay,
    this.canName = false,
  });
  final String id;
  final bool found;
  final int finders;

  /// Display name: player text, shown as data only.
  final String? name;

  /// fallback | approved | pending_mine | rejected_mine
  final String? nameState;

  /// me | handle | former | none
  final String? credit;
  final String? handle;
  final String? firstDay, myDay;
  final bool canName;
  factory AtlasEntry.fromJson(Json j) => AtlasEntry(
        id: j['id'] as String,
        found: j['found'] as bool,
        finders: _int(j['finders']),
        name: j['name'] as String?,
        nameState: j['nameState'] as String?,
        credit: j['credit'] as String?,
        handle: j['handle'] as String?,
        firstDay: j['firstDay'] as String?,
        myDay: j['myDay'] as String?,
        canName: j['canName'] as bool? ?? false,
      );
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

/// One find on the Mistcoast map: the latest find on that tile (server picks the tile).
class MapFind {
  const MapFind(this.tile, this.speciesId, this.day);
  final int tile;
  final String speciesId, day;
}

/// Sync `map`: the finds placed on the camp map. Finds made before 1E carry
/// no tile and are simply absent; a server older than 1E sends no `map`.
class MapView {
  const MapView(this.version, this.finds);
  static const empty = MapView(1, []);
  final int version;
  final List<MapFind> finds;
  factory MapView.fromJson(Json? j) {
    if (j == null) return empty;
    final finds = <MapFind>[];
    for (final e in (j['finds'] as List? ?? const [])) {
      final f = e as Json;
      final tile = _intOrNull(f['tile']);
      final species = f['speciesId'] as String?;
      if (tile == null || species == null) continue;
      finds.add(MapFind(tile, species, f['day'] as String? ?? ''));
    }
    return MapView(_intOrNull(j['version']) ?? 1, finds);
  }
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
    this.discovery,
    this.atlas = const [],
    this.moderator = false,
    this.map = MapView.empty,
  });

  /// The camp map's finds (empty from a server older than 1E).
  final MapView map;

  /// Null from a server older than 1D.
  final DiscoveryState? discovery;
  final List<AtlasEntry> atlas;

  /// The caller may use the moderation screen.
  final bool moderator;

  AtlasEntry? atlasEntry(String speciesId) {
    for (final a in atlas) {
      if (a.id == speciesId) return a;
    }
    return null;
  }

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
        discovery: j['discovery'] == null ? null : DiscoveryState.fromJson(j['discovery'] as Json),
        atlas: _list(j['atlas'], AtlasEntry.fromJson),
        moderator: j['moderator'] as bool? ?? false,
        map: MapView.fromJson(j['map'] as Json?),
      );
}
