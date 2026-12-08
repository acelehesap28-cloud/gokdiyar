import 'dart:convert';
import 'dart:io';
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/model/sync.dart';
import 'package:gokdiyar/story/letter_context.dart';
import 'package:gokdiyar/story/names.dart';
import 'package:gokdiyar/story/tr_morph.dart';

Map<String, dynamic> fx(String n) => jsonDecode(File('test/fixtures/$n').readAsStringSync()) as Map<String, dynamic>;
SyncState state([void Function(Map<String, dynamic>)? edit]) {
  final j = fx('sync_established.json');
  edit?.call(j);
  return SyncState.fromJson(j);
}

const weatherTags = {'fog', 'rain', 'clear_night', 'heat', 'frost', 'wind', 'none', 'unknown'};

void main() {
  const tr = Locale('tr'), en = Locale('en');

  test('exactly one weather tag, from the next hours of the forecast', () {
    final c = dawnContext(state(), tr, daysAway: 0);
    expect(c.tags.intersection(weatherTags), {'fog'});
  });

  test('every forecast type maps to its tag; empty forecast → unknown', () {
    for (final t in ['fog', 'rain', 'clear_night', 'heat', 'frost', 'wind', 'none']) {
      final s = state((j) => j['forecast'] = [for (var i = 0; i < 6; i++) {'start': 1796637600000 + i * 3600000, 'type': t}]);
      expect(dawnContext(s, tr, daysAway: 0).tags.intersection(weatherTags), {t});
    }
    expect(dawnContext(state((j) => j['forecast'] = []), tr, daysAway: 0).tags.intersection(weatherTags), {'unknown'});
  });

  test('no tarnish tag without tarnishing fog; witness and jars tags follow the state', () {
    final c = dawnContext(state(), tr, daysAway: 0);
    expect(c.tags.contains('tarnish'), isFalse);
    expect(c.tags.contains('witness'), isTrue);
    expect(c.tags.contains('jars_full'), isTrue);
    final t = dawnContext(state((j) => (j['fog'] as Map)['tarnishingMilli'] = 4000), tr, daysAway: 0);
    expect(t.tags.contains('tarnish'), isTrue);
  });

  test('yields are formatted in the locale; P.S. tags follow the jars', () {
    final c = dawnContext(state(), tr, daysAway: 0);
    expect(c.lookup('yield.fog_silver'), '8,7');
    expect(c.tags.containsAll({'ps_fog', 'ps_rain'}), isTrue);
    expect(dawnContext(state(), en, daysAway: 0).lookup('yield.fog_silver'), '8.7');
  });

  test('city names per language; region is a compound name in Turkish', () {
    expect(cityName('lon', 'tr'), 'Londra');
    expect(cityName('sin', 'tr'), 'Singapur');
    expect(cityName('ist', 'en'), 'Istanbul');
    final c = dawnContext(state(), tr, daysAway: 0);
    expect((c.lookup('city.name') as TrName).text, 'İstanbul');
    expect((c.lookup('region.name') as TrName).compound, isTrue);
  });

  test('away after 2 days; first week from dayOnPlanet', () {
    expect(dawnContext(state(), tr, daysAway: 2).tags.contains('away'), isTrue);
    expect(dawnContext(state(), tr, daysAway: 1).tags.contains('away'), isFalse);
    expect(dawnContext(state(), tr, daysAway: 0).tags.contains('first_week'), isTrue);
    expect(dawnContext(state((j) => (j['player'] as Map)['dayOnPlanet'] = 30), tr, daysAway: 0).tags.contains('first_week'), isFalse);
  });
}
