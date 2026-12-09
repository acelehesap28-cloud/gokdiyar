// The Mistcoast camp map: content/map/mistcoast.v1.json, copied to
// assets/map/mistcoast.json by tool/copy_content.py. The server reads the same
// file, so the tiles, their ids and the reveal rule agree (plan 1E, R4).

import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

typedef _Json = Map<String, dynamic>;

/// Pixel layout of the painted map (pointy-top hexes on a [size]² art).
class MapLayout {
  const MapLayout({required this.size, required this.hexPx, required this.originX, required this.originY});
  final double size, hexPx, originX, originY;
  factory MapLayout.fromJson(_Json j) {
    final o = j['origin'] as List;
    return MapLayout(
      size: (j['size'] as num).toDouble(),
      hexPx: (j['hexPx'] as num).toDouble(),
      originX: (o[0] as num).toDouble(),
      originY: (o[1] as num).toDouble(),
    );
  }
}

class MapTile {
  const MapTile(this.id, this.q, this.r, this.ring, this.biome);
  final int id, q, r, ring;

  /// camp | marsh | forest | ridge | sea
  final String biome;
  factory MapTile.fromJson(_Json j) =>
      MapTile((j['id'] as num).toInt(), (j['q'] as num).toInt(), (j['r'] as num).toInt(), (j['ring'] as num).toInt(), j['biome'] as String);
}

class MapData {
  MapData(this.layout, List<MapTile> tiles, {this.radius = 6})
      : tiles = List.unmodifiable(tiles),
        _byQr = {for (final t in tiles) _key(t.q, t.r): t.id};

  static const assetPath = 'assets/map/mistcoast.json';

  /// The camp tile: every crew camps here (Ruling R2).
  static const campTile = 0;

  final MapLayout layout;
  final int radius;

  /// Indexed by id (ids are 0..n-1, ring by ring).
  final List<MapTile> tiles;
  final Map<int, int> _byQr;

  static int _key(int q, int r) => (q + 64) * 256 + (r + 64);

  static const _dirs = [(1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1)];

  /// The tile at axial (q, r), or null outside the map.
  int? idAt(int q, int r) => _byQr[_key(q, r)];

  /// Neighbouring tile ids, ascending.
  List<int> neighbours(int id) {
    if (id < 0 || id >= tiles.length) return const [];
    final t = tiles[id];
    final out = <int>[];
    for (final d in _dirs) {
      final n = idAt(t.q + d.$1, t.r + d.$2);
      if (n != null) out.add(n);
    }
    return out..sort();
  }

  /// Rule R4 (same as server/src/game/map.ts and content/map/build/gen-map.js):
  /// the camp and ring 1, plus every find tile and its neighbours.
  /// Unknown tile ids are ignored.
  Set<int> revealedSet(Iterable<int> findTiles) {
    final out = <int>{campTile, ...neighbours(campTile)};
    for (final t in findTiles) {
      if (t < 0 || t >= tiles.length) continue;
      out
        ..add(t)
        ..addAll(neighbours(t));
    }
    return out;
  }

  factory MapData.fromJson(_Json j) {
    final tiles = [for (final t in j['tiles'] as List) MapTile.fromJson(t as _Json)]..sort((a, b) => a.id.compareTo(b.id));
    return MapData(MapLayout.fromJson(j['layout'] as _Json), tiles, radius: (j['radius'] as num?)?.toInt() ?? 6);
  }

  static Future<MapData> load(AssetBundle bundle) async => MapData.fromJson(jsonDecode(await bundle.loadString(assetPath)) as _Json);
}

/// The bundled map; tests override it.
final mapDataProvider = FutureProvider<MapData>((ref) => MapData.load(rootBundle), retry: (_, __) => null);
