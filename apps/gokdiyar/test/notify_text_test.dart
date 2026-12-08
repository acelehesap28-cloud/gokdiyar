import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/story/banned.dart';

void main() {
  test('notification texts contain no pressure wording and no countdown numbers (TR and EN)', () {
    for (final f in ['lib/l10n/app_tr.arb', 'lib/l10n/app_en.arb']) {
      final arb = jsonDecode(File(f).readAsStringSync()) as Map<String, dynamic>;
      final texts = arb.entries.where((e) => e.key.startsWith('notif')).map((e) => e.value as String).toList();
      expect(texts, isNotEmpty, reason: f);
      for (final t in texts) {
        expect(bannedIn(t), isNull, reason: '$f: "$t"');
        expect(RegExp(r'\d').hasMatch(t), isFalse, reason: 'no countdown numbers: $t');
      }
    }
  });

  test('ordinary words pass the banned list', () {
    for (final ok in ['Hava serin.', 'Bu yüzden erken kalktık.', 'Yüzüncü kez söyledim.', 'Gölün yüzeyi', 'closer to the ridge', 'the surface of the lake', 'Expedition Zero was lost.']) {
      expect(bannedIn(ok), isNull, reason: ok);
    }
    for (final bad in ['Seriyi bozma!', 'Kaybetme!', 'Son şans', 'Acele et', "Don't lose your streak", 'her face was pale']) {
      expect(bannedIn(bad), isNotNull, reason: bad);
    }
  });
}
