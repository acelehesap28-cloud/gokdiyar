import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/world/hex.dart';

import '../support/world_host.dart';

void main() {
  final m = loadTestMap();

  test('127 tiles, ids 0..126, the camp at the centre', () {
    expect(m.tiles.length, 127);
    for (var i = 0; i < m.tiles.length; i++) {
      expect(m.tiles[i].id, i);
    }
    expect(m.tiles[0].q, 0);
    expect(m.tiles[0].r, 0);
    expect(m.tiles[0].biome, 'camp');
  });

  test('hexCenter matches the generator layout for 5 tiles', () {
    // Pixel centres computed by content/map/build/gen-map.js's formula.
    const expected = {
      0: (512.0, 512.0),
      1: (587.076781, 512.0),
      7: (662.153563, 512.0),
      64: (774.768735, 707.0552),
      126: (924.922298, 446.9816),
    };
    expected.forEach((id, xy) {
      final t = m.tiles[id];
      final c = hexCenter(t.q, t.r, m.layout);
      expect(c.dx, closeTo(xy.$1, 1e-5), reason: 'tile $id x');
      expect(c.dy, closeTo(xy.$2, 1e-5), reason: 'tile $id y');
    });
  });

  test('tileAt(hexCenter(t)) is t for every tile; outside the map is null', () {
    for (final t in m.tiles) {
      expect(tileAt(hexCenter(t.q, t.r, m.layout), m), t.id);
    }
    expect(tileAt(const Offset(2, 2), m), isNull);
    expect(tileAt(const Offset(1020, 512), m), isNull);
  });

  test('500 random points within 0.95 of the inner radius map to their own hex (taps near an edge)', () {
    final rnd = math.Random(19721);
    final inner = hexInnerRadius(m.layout);
    for (var i = 0; i < 500; i++) {
      final t = m.tiles[rnd.nextInt(m.tiles.length)];
      final a = rnd.nextDouble() * 2 * math.pi;
      // biased toward the edge: most points sit in the outer band
      final d = inner * 0.95 * math.sqrt(rnd.nextDouble());
      final c = hexCenter(t.q, t.r, m.layout);
      final p = c + Offset(math.cos(a), math.sin(a)) * d;
      expect(tileAt(p, m), t.id, reason: 'point $p of tile ${t.id}');
      // The same point seen at 3x zoom: screen = art * k * 3, back to art.
      const k = 0.78125 * 3;
      expect(tileAt((p * k) / k, m), t.id);
    }
  });

  test('neighbours: the camp touches ring 1; an edge tile has fewer than 6', () {
    expect(neighbours(0, m), [1, 2, 3, 4, 5, 6]);
    for (final t in m.tiles) {
      final n = neighbours(t.id, m);
      expect(n.length, t.ring == 6 ? lessThan(6) : 6, reason: 'tile ${t.id}');
      for (final o in n) {
        expect(neighbours(o, m), contains(t.id));
      }
    }
  });

  test('hexCorners: a pointy-top hex (a corner straight up)', () {
    final c = hexCorners(Offset.zero, 10);
    expect(c.length, 6);
    expect(c.any((p) => (p.dx).abs() < 1e-9 && (p.dy + 10).abs() < 1e-9), isTrue);
  });
}
