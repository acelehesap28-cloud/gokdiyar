import 'dart:convert';
import 'dart:io';
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/model/sync.dart';
import 'package:gokdiyar/story/campfire.dart';
import 'package:gokdiyar/story/grammar.dart';

import 'support/letters.dart';

SyncState fixture([void Function(Map<String, dynamic>)? edit]) {
  final j = jsonDecode(File('test/fixtures/sync_established.json').readAsStringSync()) as Map<String, dynamic>;
  edit?.call(j);
  return SyncState.fromJson(j);
}

CampfireRecap recap(SyncState s, {String lang = 'tr', int daysAway = 0, Memory? mem, String today = '2026-12-07'}) => buildCampfire(
      s,
      selinEvening: loadGrammar('selin/evening.$lang.json'),
      lin: loadGrammar('lin/campfire.$lang.json'),
      locale: Locale(lang),
      memory: mem ?? Memory(),
      seed: 'acct|$today|campfire',
      today: today,
      daysAway: daysAway,
    );

void main() {
  test("recap uses today's harvest and today's sky", () {
    final s = fixture((j) => j['today'] = {
          'harvested': [
            {'asset': 'fog_silver', 'amount': 4300},
          ],
          'drew': false,
        });
    final r = recap(s);
    expect(r.gathered.map((g) => (g.asset, g.amount)), [('fog_silver', 4300)]);
    expect(r.sky.first.type, 'fog');
    expect(r.selin, isNotEmpty);
    expect(r.lin, isNotEmpty);
  });

  test('the Steady Draw counts as gathered once taken', () {
    final r = recap(fixture((j) => j['today'] = {'harvested': [], 'drew': true}));
    expect(r.gathered.map((g) => g.asset).toSet(), {'rain_glass', 'fog_silver', 'star_salt'});
  });

  test('away for 5 days → Lin welcomes the player back', () {
    final lin = loadGrammar('lin/campfire.tr.json');
    final awayTexts = lin.options.where((o) => o.rule == 'note_away').map((o) => o.text).toSet();
    for (var d = 1; d <= 9; d++) {
      expect(awayTexts, contains(recap(fixture(), daysAway: 5, today: '2026-12-0$d').lin));
    }
    expect(awayTexts, isNot(contains(recap(fixture(), daysAway: 0).lin)));
  });

  test('both languages render without leftovers for every evening sky', () {
    for (final lang in ['tr', 'en']) {
      for (final t in ['fog', 'rain', 'clear_night', 'heat', 'frost', 'wind', 'none']) {
        final s = fixture((j) => (j['weather'] as Map)['windows'] = [
              {'type': t, 'start': 1796594400000, 'end': 1796601600000},
            ]);
        final r = recap(s, lang: lang);
        expect('${r.selin} ${r.lin}', isNot(contains('#')), reason: '$lang $t');
        expect('${r.selin} ${r.lin}', isNot(contains('{')), reason: '$lang $t');
      }
    }
  });
}
