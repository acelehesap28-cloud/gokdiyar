import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/model/sync.dart';

import '../support/world_host.dart';

void main() {
  final m = loadTestMap();

  test('revealedSet equals every case of the shared fixture (same rule as the server)', () {
    final cases = jsonDecode(File('test/fixtures/map_revealed.v1.json').readAsStringSync()) as List;
    expect(cases.length, greaterThanOrEqualTo(6));
    for (final c in cases) {
      final j = c as Map<String, dynamic>;
      final finds = [for (final f in j['finds'] as List) (f as num).toInt()];
      final want = [for (final f in j['revealed'] as List) (f as num).toInt()];
      expect(m.revealedSet(finds).toList()..sort(), want, reason: 'finds $finds');
    }
  });

  test('revealedSet ignores tile ids outside the map', () {
    expect(m.revealedSet([-1, 127, 999]).toList()..sort(), [0, 1, 2, 3, 4, 5, 6]);
  });

  test('sync map: absent, null tiles and normal finds', () {
    expect(MapView.fromJson(null).finds, isEmpty);
    final v = MapView.fromJson({
      'version': 1,
      'finds': [
        {'tile': 7, 'speciesId': 'constellation-moth', 'day': '2026-12-08'},
        {'tile': null, 'speciesId': 'breathing-fan-lichen', 'day': '2026-11-01'},
      ],
    });
    expect(v.finds.length, 1);
    expect(v.finds.single.tile, 7);
    expect(v.finds.single.speciesId, 'constellation-moth');
    final s = jsonDecode(File('test/fixtures/sync_established.json').readAsStringSync()) as Map<String, dynamic>;
    expect(SyncState.fromJson(s).map.finds, isEmpty);
    s.remove('map');
    expect(SyncState.fromJson(s).map.finds, isEmpty); // a server older than 1E
  });
}
