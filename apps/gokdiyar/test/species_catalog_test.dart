import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/species/catalog.dart';

import 'support/species.dart';

class _Bundle extends CachingAssetBundle {
  _Bundle(this.files);
  final Map<String, String> files;
  @override
  Future<ByteData> load(String key) async {
    final s = files[key];
    if (s == null) throw StateError('missing asset $key');
    return ByteData.sublistView(Uint8List.fromList(utf8.encode(s)));
  }
}

void main() {
  test('loads the bundled catalog and gives habitat in TR and EN', () async {
    final c = await SpeciesCatalog.load(_Bundle({SpeciesCatalog.assetPath: jsonEncode(testCatalog)}));
    final lichen = c.byId('breathing-fan-lichen')!;
    expect(lichen.kind, 'flora');
    expect(lichen.weather, 'fog');
    expect(lichen.rarity, 'common');
    expect(lichen.text(const Locale('tr')).habitat, 'Islak bazalt kayalar');
    expect(lichen.text(const Locale('en')).habitat, 'Wet basalt boulders');
    expect(lichen.text(const Locale('en')).note, contains('fans unfold'));
    expect(c.byId('nope'), isNull);
  });

  test('a species without an approved plate has no plate assets (placeholder instead)', () async {
    final c = await SpeciesCatalog.load(_Bundle({SpeciesCatalog.assetPath: jsonEncode(testCatalog)}));
    final lichen = c.byId('breathing-fan-lichen')!;
    expect(lichen.hasPlate, isFalse);
    expect(lichen.plateAsset, isNull);
    expect(lichen.thumbAsset, isNull);
    expect(lichen.maskAsset, isNull);
    final moth = c.byId('constellation-moth')!;
    expect(moth.hasPlate, isTrue);
    expect(moth.plateAsset, 'assets/species/constellation-moth-plate.webp');
    expect(moth.thumbAsset, 'assets/species/constellation-moth-thumb.webp');
    expect(moth.maskAsset, 'assets/species/constellation-moth-mask.webp');
  });

  test('an unknown locale falls back to English', () {
    final c = SpeciesCatalog.fromJson(testCatalog);
    expect(c.byId('constellation-moth')!.text(const Locale('de')).habitat, 'Pale stones on the shore');
  });

  test('the real catalog (copied by tool/copy_content.py) parses: 36 species', () {
    final c = SpeciesCatalog.fromJson(jsonDecode(File('assets/species/catalog.json').readAsStringSync()) as Map<String, dynamic>);
    expect(c.all, hasLength(36));
    for (final s in c.all) {
      expect(s.text(const Locale('tr')).habitat, isNotEmpty, reason: s.id);
      expect(s.text(const Locale('en')).habitat, isNotEmpty, reason: s.id);
    }
  });
}
