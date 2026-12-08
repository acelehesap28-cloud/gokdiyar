// The species catalog bundled with the app: content/species/catalog.v1.json,
// copied to assets/species/catalog.json by tool/copy_content.py together with
// the approved plates (assets/species/<id>-{plate,thumb,mask}.webp).
// Only species whose art is "approved" have plate files; every other species
// shows a calm paper placeholder instead.

import 'dart:convert';
import 'dart:ui';

import 'package:flutter/services.dart';

import 'naming.dart' show fnv1a32;

typedef _Json = Map<String, dynamic>;

class SpeciesText {
  const SpeciesText(this.habitat, this.note);
  final String habitat, note;
}

class SpeciesInfo {
  const SpeciesInfo({
    required this.id,
    required this.kind,
    required this.weather,
    required this.rarity,
    required this.art,
    required Map<String, SpeciesText> texts,
    this.bodyPlan = '',
    this.epithets = const [],
  }) : _texts = texts;
  final String id;

  /// Body plan (medusa, moth, lichen…): picks the genus morphemes.
  final String bodyPlan;

  /// The five curated epithets offered by the guided name builder.
  final List<String> epithets;

  /// flora | fauna
  final String kind;

  /// fog | rain | clear_night
  final String weather;
  final String rarity;

  /// draft | approved | rejected (founder approval of the plate)
  final String art;
  final Map<String, SpeciesText> _texts;

  bool get hasPlate => art == 'approved';
  // Flat files: Flutter bundles only the files directly in a listed asset
  // directory, so per-species subfolders would silently never ship.
  String? get plateAsset => hasPlate ? 'assets/species/$id-plate.webp' : null;
  String? get thumbAsset => hasPlate ? 'assets/species/$id-thumb.webp' : null;
  String? get maskAsset => hasPlate ? 'assets/species/$id-mask.webp' : null;

  /// Habitat line and field note in the player's language (English otherwise).
  SpeciesText text(Locale locale) => _texts[locale.languageCode] ?? _texts['en'] ?? _texts.values.first;

  factory SpeciesInfo.fromJson(_Json j) => SpeciesInfo(
        id: j['id'] as String,
        kind: j['kind'] as String,
        weather: j['weather'] as String,
        rarity: j['rarity'] as String,
        art: j['art'] as String? ?? 'draft',
        bodyPlan: j['bodyPlan'] as String? ?? '',
        epithets: [for (final e in (j['epithets'] as List? ?? const [])) e as String],
        texts: {
          for (final e in (j['text'] as Map).entries) e.key as String: SpeciesText((e.value as Map)['habitat'] as String, (e.value as Map)['note'] as String),
        },
      );
}

class SpeciesCatalog {
  SpeciesCatalog(List<SpeciesInfo> species, {Map<String, List<String>> genus = const {}})
      : all = List.unmodifiable(species),
        _byId = {for (final s in species) s.id: s},
        _genus = genus;

  static const assetPath = 'assets/species/catalog.json';

  final List<SpeciesInfo> all;
  final Map<String, SpeciesInfo> _byId;

  final Map<String, List<String>> _genus;

  SpeciesInfo? byId(String id) => _byId[id];

  /// The species' genus: genus[bodyPlan][fnv1a32(id) % len] (server guided.ts). Null if absent.
  String? genusOf(SpeciesInfo s) {
    final list = _genus[s.bodyPlan];
    if (list == null || list.isEmpty) return null;
    return list[fnv1a32(s.id) % list.length];
  }

  factory SpeciesCatalog.fromJson(_Json j) => SpeciesCatalog(
        [for (final s in j['species'] as List) SpeciesInfo.fromJson(s as _Json)],
        genus: {
          for (final e in (((j['morphemes'] as Map?)?['genus'] as Map?) ?? const {}).entries)
            e.key as String: [for (final g in e.value as List) g as String],
        },
      );

  static Future<SpeciesCatalog> load(AssetBundle bundle) async =>
      SpeciesCatalog.fromJson(jsonDecode(await bundle.loadString(assetPath, cache: false)) as _Json);
}
