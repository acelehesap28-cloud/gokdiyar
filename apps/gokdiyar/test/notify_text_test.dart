import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Spec §2.4: no loss, streak, guilt or countdown wording in notifications.
const banned = ['kaybet', 'seri', 'son şans', 'acele', 'kaldı', 'kaçır', 'lose', 'streak', 'last chance', 'hurry', 'miss out', 'expires'];

void main() {
  test('notification texts contain no banned words (TR and EN)', () {
    for (final f in ['lib/l10n/app_tr.arb', 'lib/l10n/app_en.arb']) {
      final arb = jsonDecode(File(f).readAsStringSync()) as Map<String, dynamic>;
      final texts = arb.entries.where((e) => e.key.startsWith('notif')).map((e) => (e.value as String).toLowerCase()).toList();
      expect(texts, isNotEmpty, reason: f);
      for (final t in texts) {
        for (final b in banned) {
          expect(t.contains(b), isFalse, reason: '$f: "$t" contains "$b"');
        }
        expect(RegExp(r'\d').hasMatch(t), isFalse, reason: 'no countdown numbers: $t');
      }
    }
  });
}
