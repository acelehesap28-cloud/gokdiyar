import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/scene/scene_assets.dart';

Uint8List solid(int w, int h, int v) => Uint8List(w * h * 4)..fillRange(0, w * h * 4, v);

void main() {
  test('packMaskBytes splits sky and lake at the horizon and keeps depth in alpha', () {
    const w = 768, h = 1344;
    final out = packMaskBytes(solid(w, h, 0), solid(w, h, 255), solid(w, h, 128), w, h);
    int at(int x, int y, int c) => out[(y * w + x) * 4 + c];
    expect(at(100, 100, 1), 255, reason: 'sky above horizon');
    expect(at(100, 100, 2), 0);
    expect(at(100, 1000, 1), 0);
    expect(at(100, 1000, 2), 255, reason: 'lake below horizon, left of x=676');
    expect(at(700, 1000, 2), 0, reason: 'right of the lake edge');
    expect(at(10, 10, 3), 128, reason: 'depth');
    expect(at(10, 10, 0), 0, reason: 'no medusa where the jelly mask is dark');
  });
}
