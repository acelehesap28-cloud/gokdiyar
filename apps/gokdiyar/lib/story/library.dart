import 'dart:convert';

import 'package:flutter/services.dart';

import 'grammar.dart';

/// Letter grammars bundled with the app (copied from content/letters by tool/copy_content.py).
class LetterLibrary {
  LetterLibrary(this._grammars);
  final Map<String, Grammar> _grammars;

  /// e.g. grammar('selin', 'dawn', 'tr')
  Grammar grammar(String who, String kind, String lang) =>
      _grammars['$who/$kind.$lang'] ?? _grammars['$who/$kind.en']!;

  static const files = ['selin/dawn', 'selin/evening', 'lin/campfire'];

  static Future<LetterLibrary> load([AssetBundle? bundle]) async {
    final b = bundle ?? rootBundle;
    final out = <String, Grammar>{};
    for (final f in files) {
      for (final lang in ['tr', 'en']) {
        final key = '$f.$lang';
        out[key] = Grammar.fromJson(jsonDecode(await b.loadString('assets/letters/$key.json')) as Map<String, dynamic>);
      }
    }
    return LetterLibrary(out);
  }
}
