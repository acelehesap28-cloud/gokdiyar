import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/story/banned.dart';
import 'package:gokdiyar/story/grammar.dart';
import 'package:gokdiyar/story/seed.dart';

import 'support/letters.dart';

void main() {
  for (final lang in ['tr', 'en']) {
    test('Selin dawn ($lang): every profile renders, in range, nothing left over, nothing banned', () {
      final g = loadGrammar('selin/dawn.$lang.json');
      final range = wordRange(lang);
      var n = 0;
      for (final w in weatherProfiles) {
        for (final e in extraProfiles) {
          for (final ps in psProfiles) {
            for (var s = 0; s < 25; s++) {
              final city = citiesByLang[lang]![s % citiesByLang[lang]!.length];
              final ctx = syntheticDawn(lang, {w, ...e, ...ps}, day: 1 + s, city: city);
              final text = g.expand('root', ctx, Memory(), Rng('acct|$s|$w|${e.join()}|${ps.join()}'), '2026-12-08');
              n++;
              expect(RegExp(r'[#{}]').hasMatch(text), isFalse, reason: text);
              final words = wordCount(text);
              expect(words, inInclusiveRange(range.min, range.max), reason: '$words words: $text');
              expect(bannedIn(text), isNull, reason: text);
            }
          }
        }
      }
      expect(n, 8 * 8 * 5 * 25);
    });

    test('Selin dawn ($lang): the weather opening always matches the sky', () {
      final g = loadGrammar('selin/dawn.$lang.json');
      final opening = {for (final o in g.options.where((o) => o.rule == 'weather_open')) o.id: o.need};
      for (final w in weatherProfiles) {
        final mem = Memory();
        for (var d = 0; d < 20; d++) {
          g.expand('root', syntheticDawn(lang, {w, 'ps_none'}), mem, Rng('w$w$d'), '2027-01-${(d + 1).toString().padLeft(2, '0')}');
        }
        final usedOpenings = mem.lastUsed.keys.where(opening.containsKey);
        expect(usedOpenings, isNotEmpty);
        for (final id in usedOpenings) {
          expect(opening[id], contains(w), reason: '$id under $w');
        }
      }
    });

    test('Selin dawn ($lang): no fragment repeats while a fresh one exists (60 days per profile)', () {
      final g = loadGrammar('selin/dawn.$lang.json');
      for (final w in weatherProfiles) {
        final tags = {w, 'ps_fog'};
        final ctx = syntheticDawn(lang, tags);
        final mem = Memory();
        final lastDay = <String, int>{};
        final fitting = <String, int>{};
        for (final o in g.options) {
          if (o.need.every(ctx.tags.contains) && !o.forbid.any(ctx.tags.contains)) fitting[o.rule] = (fitting[o.rule] ?? 0) + 1;
        }
        final ruleOf = {for (final o in g.options) o.id: o.rule};
        final kindOf = {for (final o in g.options) o.id: o.kind};
        for (var d = 0; d < 60; d++) {
          final date = DateTime(2027, 1, 1).add(Duration(days: d)).toIso8601String().substring(0, 10);
          final before = Map.of(mem.lastUsed);
          g.expand('root', ctx, mem, Rng('rep$w$d'), date);
          for (final e in mem.lastUsed.entries) {
            if (before[e.key] == e.value) continue; // not used today
            if (kindOf[e.key] == 'frame') continue;
            final prev = lastDay[e.key];
            if (prev != null) {
              final gap = d - prev;
              final pool = fitting[ruleOf[e.key]]!;
              expect(gap, greaterThanOrEqualTo(pool < Memory.windowFor(kindOf[e.key]!) ? pool : Memory.windowFor(kindOf[e.key]!)),
                  reason: '${e.key} repeated after $gap days with $pool options ($w)');
            }
            lastDay[e.key] = d;
          }
        }
      }
    });
  }
}
