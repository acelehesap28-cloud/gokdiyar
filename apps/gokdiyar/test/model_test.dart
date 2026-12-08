import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/model/sync.dart';

Map<String, dynamic> fixture(String name) => jsonDecode(File('test/fixtures/$name').readAsStringSync()) as Map<String, dynamic>;

void main() {
  test('established player fixture parses', () {
    final s = SyncState.fromJson(fixture('sync_established.json'));
    expect(s.player.city, 'ist');
    expect(s.player.accountCode, hasLength(16));
    expect(s.jars!.grants.map((g) => g.asset), ['fog_silver', 'rain_glass']);
    expect(s.jars!.witnessedNow, isTrue);
    expect(s.draw.available, isTrue);
    expect(s.balances['star_salt'], 1000);
    expect(s.cities, hasLength(13));
    expect(s.surveys.single.category, 'botanical');
    expect(s.patrons.map((p) => p.id), ['sterling', 'academy']);
    expect(s.patrons.first.quotes['map'], greaterThan(0));
    expect(s.attribution, 'Data from MET Norway');
  });

  test('new player fixture parses', () {
    final s = SyncState.fromJson(fixture('sync_new.json'));
    expect(s.player.city, isNull);
    expect(s.jars, isNull);
    expect(s.weather.current, isNull);
    expect(s.balances, isEmpty);
    expect(s.discovery!.availableToday, isFalse);
    expect(s.discovery!.today, isNull);
    expect(s.surveys, isEmpty);
  });

  test('established fixture carries discovery, atlas and survey premium', () {
    final s = SyncState.fromJson(fixture('sync_established.json'));
    expect(s.atlas, hasLength(36));
    expect(s.discovery!.availableToday, isFalse);
    final t = s.discovery!.today!;
    expect(t.speciesId, 'breathing-fan-lichen');
    expect(t.isNew, isTrue);
    expect(t.isFirst, isTrue);
    expect(t.surveyId, s.surveys.first.id);
    expect(s.surveys.first.speciesId, 'breathing-fan-lichen');
    expect(s.surveys.first.premiumBp, 5000);
    expect(s.moderator, isFalse);
    final lichen = s.atlas.firstWhere((a) => a.id == 'breathing-fan-lichen');
    expect(lichen.found, isTrue);
    expect(lichen.name, 'Lumenara solgun');
    expect(lichen.nameState, 'fallback');
    expect(lichen.credit, 'me');
    expect(lichen.handle, isNull);
    expect(lichen.canName, isTrue);
    final moth = s.atlas.firstWhere((a) => a.id == 'constellation-moth');
    expect(moth.handle, 'Kâşif 3F9A');
    expect(moth.finders, 3);
    final blank = s.atlas.firstWhere((a) => a.id == 'aurora-veil-medusa');
    expect(blank.found, isFalse);
    expect(blank.name, isNull);
    expect(blank.canName, isFalse);
  });

  test('an older sync without the 1D keys still parses', () {
    final j = fixture('sync_established.json')
      ..remove('discovery')
      ..remove('atlas')
      ..remove('moderator');
    j['surveys'] = [
      {'id': 'a', 'category': 'map'}
    ];
    final s = SyncState.fromJson(j);
    expect(s.discovery, isNull);
    expect(s.atlas, isEmpty);
    expect(s.moderator, isFalse);
    expect(s.surveys.single.premiumBp, 0);
    expect(s.surveys.single.speciesId, isNull);
  });

  test('unknown future fields are ignored', () {
    final j = fixture('sync_established.json');
    j['somethingNew'] = <String, dynamic>{'x': 1};
    j['player'] = Map<String, dynamic>.from(j['player'] as Map)..['extra'] = true;
    expect(() => SyncState.fromJson(j), returnsNormally);
  });
}
