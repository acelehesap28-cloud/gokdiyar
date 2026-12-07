import 'dart:async';
import 'dart:isolate';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/services.dart';

import 'time_of_day.dart';

const _dir = 'assets/scene/mistcoast';

/// Asset file stem per time of day ("r1" is the golden-hour key art).
const sceneStem = {
  SceneTime.night: 'night',
  SceneTime.dawn: 'dawn',
  SceneTime.day: 'day',
  SceneTime.dusk: 'r1',
};

String cleanAsset(SceneTime t) => '$_dir/clean_${sceneStem[t]}.jpg';
String origAsset(SceneTime t) => '$_dir/${sceneStem[t]}.jpg';
const rainCleanAsset = '$_dir/clean_rain.jpg';
const rainOrigAsset = '$_dir/rain.jpg';

/// Medusa regions in art pixels: centre x, centre y, bell radius (art bible §2.4).
const jellyRegions = [(163, 150, 62), (427, 40, 52), (511, 205, 36), (100, 255, 40), (283, 333, 24)];

/// All GPU images the scene shader needs.
class SceneImages {
  SceneImages(this.clean, this.orig, this.rainClean, this.rainOrig, this.mask);
  final Map<SceneTime, ui.Image> clean;
  final Map<SceneTime, ui.Image> orig;
  final ui.Image rainClean;
  final ui.Image rainOrig;
  final ui.Image mask;

  /// Frees GPU/CPU memory of every image.
  void dispose() {
    for (final i in [...clean.values, ...orig.values, rainClean, rainOrig, mask]) {
      i.dispose();
    }
  }

  static Future<ui.Image> _decode(AssetBundle b, String path) async {
    final data = await b.load(path);
    final codec = await ui.instantiateImageCodec(data.buffer.asUint8List());
    return (await codec.getNextFrame()).image;
  }

  static Future<SceneImages> load([AssetBundle? bundle]) async {
    final b = bundle ?? rootBundle;
    final clean = <SceneTime, ui.Image>{};
    final orig = <SceneTime, ui.Image>{};
    for (final t in SceneTime.values) {
      clean[t] = await _decode(b, cleanAsset(t));
      orig[t] = await _decode(b, origAsset(t));
    }
    final masks = await Future.wait([
      _decode(b, '$_dir/mask_jelly.jpg'),
      _decode(b, '$_dir/mask_lake.jpg'),
      _decode(b, '$_dir/depth.jpg'),
    ]);
    final packed = await packMasks(masks[0], masks[1], masks[2]);
    for (final m in masks) {
      m.dispose(); // sources are not needed once packed
    }
    return SceneImages(clean, orig, await _decode(b, rainCleanAsset), await _decode(b, rainOrigAsset), packed);
  }
}

Future<Uint8List> _rgba(ui.Image img) async =>
    (await img.toByteData(format: ui.ImageByteFormat.rawRgba))!.buffer.asUint8List();

/// Packs the AI masks into one RGBA image: R medusae (thresholded, limited to
/// [jellyRegions], 3×3 softened), G sky, B lake (split at the horizon), A depth.
/// The pixel work runs on a background isolate so the first frames stay smooth.
Future<ui.Image> packMasks(ui.Image jelly, ui.Image skyLake, ui.Image depth) async {
  final w = jelly.width, h = jelly.height;
  final j = await _rgba(jelly), s = await _rgba(skyLake), d = await _rgba(depth);
  final out = await Isolate.run(() => packMaskBytes(j, s, d, w, h));
  final c = Completer<ui.Image>();
  ui.decodeImageFromPixels(out, w, h, ui.PixelFormat.rgba8888, c.complete);
  return c.future;
}

/// Pure pixel packing (see [packMasks]); inputs are RGBA bytes of equal size.
Uint8List packMaskBytes(Uint8List j, Uint8List s, Uint8List d, int w, int h) {
  final out = Uint8List(w * h * 4);
  final horizon = (776 * h / 1344).round();
  final lakeMaxX = (676 * w / 768).round();
  double lum(Uint8List a, int i) => (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114) / 255;
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      final i = (y * w + x) * 4;
      var inJelly = false;
      for (final r in jellyRegions) {
        final rx = r.$3 * 1.35 * w / 768, cy = r.$2 * h / 1344, rr = r.$3 * h / 1344;
        if ((x - r.$1 * w / 768).abs() < rx && y > cy - rr * 1.15 && y < cy + rr * 3.6) {
          inJelly = true;
          break;
        }
      }
      final jv = inJelly ? ((lum(j, i) - 0.62) / 0.2).clamp(0.0, 1.0) : 0.0;
      final sl = lum(s, i) > 0.5;
      out[i] = (jv * 255).round();
      out[i + 1] = sl && y < horizon ? 255 : 0;
      out[i + 2] = sl && y >= horizon && x < lakeMaxX ? 255 : 0;
      out[i + 3] = (lum(d, i) * 255).round();
    }
  }
  // soften the medusa matte
  final r = Uint8List(w * h);
  for (var y = 1; y < h - 1; y++) {
    for (var x = 1; x < w - 1; x++) {
      var sum = 0;
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          sum += out[((y + dy) * w + x + dx) * 4];
        }
      }
      r[y * w + x] = sum ~/ 9;
    }
  }
  for (var k = 0; k < w * h; k++) {
    out[k * 4] = r[k];
  }
  return out;
}
