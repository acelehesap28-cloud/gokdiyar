import 'dart:convert';
import 'dart:io';
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/model/sync.dart';
import 'package:gokdiyar/story/banned.dart';
import 'package:gokdiyar/story/letter_context.dart';

import 'support/letters.dart';

final _tok = RegExp(r'#([a-z0-9_.]+)#|\{([^{}]+)\}');
const nameVars = {'city.name', 'region.name', 'crew.cartographer.first', 'crew.botanist.first', 'crew.scout.first', 'crew.cook.first'};
final englishInTurkish = RegExp(r'(?<!\p{L})(the|and|of|you|is)(?!\p{L})', unicode: true, caseSensitive: false);

void main() {
  final fixture = SyncState.fromJson(jsonDecode(File('test/fixtures/sync_established.json').readAsStringSync()) as Map<String, dynamic>);
  for (final lang in ['tr', 'en']) {
    test('Selin dawn ($lang): ids unique, rules and variables resolve, filters only on names, no banned words', () {
      final g = loadGrammar('selin/dawn.$lang.json');
      final ctx = dawnContext(fixture, Locale(lang), daysAway: 0);
      final ids = <String>{};
      for (final o in g.options) {
        expect(ids.add(o.id), isTrue, reason: 'duplicate id ${o.id}');
        expect(bannedIn(o.text), isNull, reason: '${o.id}: ${o.text}');
        if (lang == 'tr') expect(englishInTurkish.hasMatch(o.text), isFalse, reason: 'English word in ${o.id}');
        for (final m in _tok.allMatches(o.text)) {
          if (m.group(1) != null) {
            expect(g.ruleNames, contains(m.group(1)), reason: '${o.id} uses #${m.group(1)}#');
            continue;
          }
          final inner = m.group(2)!;
          if (RegExp(r'^n:\d+-\d+$').hasMatch(inner)) continue;
          final parts = inner.split('|');
          expect(ctx.lookup(parts[0]), isNotNull, reason: '${o.id} uses {${parts[0]}}, which the context does not provide');
          if (parts.length > 1 && parts[1] != 'upper') {
            expect(nameVars, contains(parts[0]), reason: '${o.id}: case filter on {${parts[0]}}, which is not a name');
          }
        }
      }
      expect(ids.length, greaterThanOrEqualTo(150), reason: 'approved plan §5.1: ~150 fragments per language');
    });
  }
}
