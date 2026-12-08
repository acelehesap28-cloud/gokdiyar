import 'dart:ui';

import '../format/units.dart';
import '../model/sync.dart';
import 'context.dart';
import 'names.dart';
import 'tr_morph.dart';

export 'context.dart';

const _weatherTypes = ['fog', 'rain', 'clear_night', 'heat', 'frost', 'wind'];

/// The one weather tag of a letter: the most frequent non-"none" type in the
/// next 6 forecast hours (ties → the earliest); all "none" → "none"; no forecast → "unknown".
String weatherTag(List<SkyWindow> forecast) {
  if (forecast.isEmpty) return 'unknown';
  final next = forecast.take(6).map((h) => h.type).toList();
  String? best;
  var bestCount = 0;
  for (final t in next) {
    if (!_weatherTypes.contains(t)) continue;
    final c = next.where((x) => x == t).length;
    if (c > bestCount) {
      best = t;
      bestCount = c;
    }
  }
  return best ?? 'none';
}

Map<String, Object> _common(SyncState s, String lang) => {
      'day': s.player.dayOnPlanet ?? 1,
      'city': {'name': regionCity(s, lang)},
      'region': {'name': regionName(lang)},
      'crew': {for (final e in crew.entries) e.key: {'first': e.value}},
    };

/// Letters are only written once a camp city exists; city names are proper names.
TrName regionCity(SyncState s, String lang) => TrName(cityName(s.player.city ?? 'ist', lang));

/// Morning letter context (Selin's Dawn letter).
LetterContext dawnContext(SyncState s, Locale l, {required int daysAway}) {
  final lang = l.languageCode == 'tr' ? 'tr' : 'en';
  final pending = s.jars?.grants ?? const <Grant>[];
  int amount(String a) => pending.where((g) => g.asset == a).fold(0, (n, g) => n + g.amount);
  final vars = _common(s, lang)
    ..['yield'] = {for (final a in ['fog_silver', 'rain_glass', 'star_salt']) a: formatMilli(amount(a), l)}
    ..['fog'] = {'tarnishing': formatMilli(s.fog.tarnishingMilli, l)};
  final tags = <String>{
    weatherTag(s.forecast),
    'morning',
    if (s.jars?.witnessedNow ?? false) 'witness',
    if (pending.any((g) => g.amount >= 1000)) 'jars_full',
    if (amount('fog_silver') > 0) 'ps_fog',
    if (amount('rain_glass') > 0) 'ps_rain',
    if (amount('star_salt') > 0) 'ps_star',
    if (pending.isEmpty) 'ps_none',
    if (s.fog.tarnishingMilli > 0) 'tarnish',
    if ((s.balances['fog_flask'] ?? 0) > 0) 'flask_owned',
    if (s.today.drew) 'draw_taken',
    if ((s.player.dayOnPlanet ?? 1) <= 7) 'first_week',
    if (daysAway >= 2) 'away',
  };
  return LetterContext(vars: vars, tags: tags);
}

/// Today's sky as the dominant type of the last 24 h of windows (by hours); none → "none".
String todayTag(List<SkyWindow> windows) {
  final hours = <String, int>{};
  for (final w in windows) {
    hours[w.type] = (hours[w.type] ?? 0) + ((w.end - w.start) ~/ 3600000);
  }
  if (hours.isEmpty) return 'none';
  return (hours.entries.toList()..sort((a, b) => b.value.compareTo(a.value))).first.key;
}

/// Evening context (Kamp Ateşi): today's sky and harvest instead of the forecast and jars.
LetterContext campfireContext(SyncState s, Locale l, {required int daysAway}) {
  final lang = l.languageCode == 'tr' ? 'tr' : 'en';
  int amount(String a) => s.today.harvested.where((g) => g.asset == a).fold(0, (n, g) => n + g.amount);
  final vars = _common(s, lang)
    ..['harvest'] = {for (final a in ['fog_silver', 'rain_glass', 'star_salt']) a: formatMilli(amount(a), l)};
  final tags = <String>{
    todayTag(s.weather.windows),
    'evening',
    if (s.today.harvested.isNotEmpty) 'h_any',
    if (amount('fog_silver') > 0) 'h_fog',
    if (amount('rain_glass') > 0) 'h_rain',
    if (amount('star_salt') > 0) 'h_star',
    if (s.today.harvested.isEmpty) 'h_none',
    if (s.today.drew) 'draw_taken',
    if ((s.player.dayOnPlanet ?? 1) <= 7) 'first_week',
    if (daysAway >= 2) 'away',
  };
  return LetterContext(vars: vars, tags: tags);
}
