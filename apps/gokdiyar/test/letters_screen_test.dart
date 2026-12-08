import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/story/archive.dart';
import 'package:gokdiyar/story/grammar.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<LetterArchive> fresh([Map<String, Object> v = const {}]) async {
  SharedPreferences.setMockInitialValues(v);
  return LetterArchive(await SharedPreferences.getInstance());
}

void main() {
  test("today's letter renders once and stays the same across restarts", () async {
    final a = await fresh();
    var calls = 0;
    String render(Memory m) {
      calls++;
      m.use('x.$calls', '2026-12-08');
      return 'letter $calls';
    }

    final first = await a.getOrRender('2026-12-08', 'dawn', render);
    final again = await LetterArchive(a.prefs).getOrRender('2026-12-08', 'dawn', render);
    expect(first.text, 'letter 1');
    expect(again.text, 'letter 1');
    expect(calls, 1);
    expect(LetterArchive(a.prefs).memory().lastUsed, {'x.1': '2026-12-08'}); // memory saved with the letter
  });

  test('before 08:00 the reader shows yesterday; from 08:00 today', () {
    expect(dawnDayToShow(DateTime(2026, 12, 8, 7, 59), '2026-12-08'), '2026-12-07');
    expect(dawnDayToShow(DateTime(2026, 12, 8, 8, 0), '2026-12-08'), '2026-12-08');
    expect(campfireOpen(DateTime(2026, 12, 8, 20, 29)), isFalse);
    expect(campfireOpen(DateTime(2026, 12, 8, 20, 30)), isTrue);
  });

  test('archive lists newest first and computes days away', () async {
    final a = await fresh();
    for (final d in ['2026-12-01', '2026-12-03', '2026-12-02']) {
      await a.getOrRender(d, 'dawn', (_) => d);
    }
    expect(a.all().map((l) => l.day), ['2026-12-03', '2026-12-02', '2026-12-01']);
    expect(a.daysAway('2026-12-08'), 5);
    expect((await fresh()).daysAway('2026-12-08'), 0);
  });

  test('unread badge clears on open', () async {
    final a = await fresh();
    await a.getOrRender('2026-12-08', 'dawn', (_) => 'x');
    expect(a.isRead('2026-12-08', 'dawn'), isFalse);
    await a.markRead('2026-12-08', 'dawn');
    expect(a.isRead('2026-12-08', 'dawn'), isTrue);
  });
}
