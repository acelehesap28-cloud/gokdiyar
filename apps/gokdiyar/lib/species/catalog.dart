// The species catalog bundled with the app: content/species/catalog.v1.json,
// copied to assets/species/catalog.json by tool/copy_content.py together with
// the approved plates (assets/species/<id>/{plate,thumb,mask}.webp).
// Only species whose art is "approved" have plate files; every other species
// shows a calm paper placeholder instead.

import 'dart:convert';
import 'dart:ui';

import 'package:flutter/services.dart';

typedef _Json = Map<String, dynamic>;

class SpeciesText {
  const SpeciesText(this.habitat, this.note);
  final String habitat, note;
}

class SpeciesInfo {
  const SpeciesInfo({required this.id, required this.kind, required this.weather, required this.rarity, required this.art, required Map<String, SpeciesText> texts})
      : _texts = texts;
  final String id;

  /// flora | fauna
  final String kind;

  /// fog | rain | clear_night
  final String weather;
  final String rarity;

  /// draft | approved | rejected (founder approval of the plate)
  final String art;
  final Map<String, SpeciesText> _texts;

  bool get hasPlate => art == 'approved';
  String? get plateAsset => hasPlate ? 'assets/species/$id/plate.webp' : null;
  String? get thumbAsset => hasPlate ? 'assets/species/$id/thumb.webp' : null;
  String? get maskAsset => hasPlate ? 'assets/species/$id/mask.webp' : null;

  /// Habitat line and field note in the player's language (English otherwise).
  SpeciesText text(Locale locale) => _texts[locale.languageCode] ?? _texts['en'] ?? _texts.values.first;

  factory SpeciesInfo.fromJson(_Json j) => SpeciesInfo(
        id: j['id'] as String,
        kind: j['kind'] as String,
        weather: j['weather'] as String,
        rarity: j['rarity'] as String,
        art: j['art'] as String? ?? 'draft',
        texts: {
          for (final e in (j['text'] as Map).entries) e.key as String: SpeciesText((e.value as Map)['habitat'] as String, (e.value as Map)['note'] as String),
        },
      );
}

class SpeciesCatalog {
  SpeciesCatalog(List<SpeciesInfo> species) : all = List.unmodifiable(species), _byId = {for (final s in species) s.id: s};

  static const assetPath = 'assets/species/catalog.json';

  final List<SpeciesInfo> all;
  final Map<String, SpeciesInfo> _byId;

  SpeciesInfo? byId(String id) => _byId[id];

  factory SpeciesCatalog.fromJson(_Json j) => SpeciesCatalog([for (final s in j['species'] as List) SpeciesInfo.fromJson(s as _Json)]);

  static Future<SpeciesCatalog> load(AssetBundle bundle) async =>
      SpeciesCatalog.fromJson(jsonDecode(await bundle.loadString(assetPath, cache: false)) as _Json);
}
