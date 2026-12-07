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
  });

  test('unknown future fields are ignored', () {
    final j = fixture('sync_established.json');
    j['somethingNew'] = <String, dynamic>{'x': 1};
    j['player'] = Map<String, dynamic>.from(j['player'] as Map)..['extra'] = true;
    expect(() => SyncState.fromJson(j), returnsNormally);
  });
}
