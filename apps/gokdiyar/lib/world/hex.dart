// Pointy-top axial hex geometry of the painted map, in art pixels.
// Copied exactly from content/map/build/gen-map.js:
//   x = origin.x + hexPx * sqrt(3) * (q + r / 2)
//   y = origin.y + hexPx * 1.5 * r

import 'dart:math' as math;
import 'dart:ui';

import 'map_data.dart';

const double _sqrt3 = 1.7320508075688772;

/// Centre of tile (q, r) on the art.
Offset hexCenter(int q, int r, MapLayout l) => Offset(l.originX + l.hexPx * _sqrt3 * (q + r / 2), l.originY + l.hexPx * 1.5 * r);

/// Distance from a hex centre to the middle of an edge.
double hexInnerRadius(MapLayout l) => l.hexPx * _sqrt3 / 2;

/// The six corners of a pointy-top hex of [size] around [c] (screen y down).
List<Offset> hexCorners(Offset c, double size) => [
      for (var i = 0; i < 6; i++) c + Offset(math.cos((60 * i - 30) * math.pi / 180), math.sin((60 * i - 30) * math.pi / 180)) * size,
    ];

/// The closed hex outline of tile (q, r), scaled by [k] (art px → target px).
Path hexPath(int q, int r, MapLayout l, {double k = 1, double grow = 1}) {
  final pts = hexCorners(hexCenter(q, r, l) * k, l.hexPx * k * grow);
  return Path()..addPolygon(pts, true);
}

/// Cube rounding of fractional axial coordinates.
(int, int) axialRound(double q, double r) {
  final s = -q - r;
  var rq = q.roundToDouble(), rr = r.roundToDouble();
  final rs = s.roundToDouble();
  final dq = (rq - q).abs(), dr = (rr - r).abs(), ds = (rs - s).abs();
  if (dq > dr && dq > ds) {
    rq = -rr - rs;
  } else if (dr > ds) {
    rr = -rq - rs;
  }
  return (rq.toInt(), rr.toInt());
}

/// The tile under art pixel [p], or null outside the map.
int? tileAt(Offset p, MapData m) {
  final l = m.layout;
  final x = (p.dx - l.originX) / l.hexPx, y = (p.dy - l.originY) / l.hexPx;
  final (q, r) = axialRound(_sqrt3 / 3 * x - y / 3, 2 / 3 * y);
  return m.idAt(q, r);
}

/// Neighbouring tile ids of [id], ascending.
List<int> neighbours(int id, MapData m) => m.neighbours(id);
