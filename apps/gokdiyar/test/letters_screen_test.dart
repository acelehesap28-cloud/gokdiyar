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

  test('before 08:00 camp time the reader shows yesterday; from 08:00 today', () {
    expect(dawnDayToShow(DateTime.utc(2026, 12, 8, 7, 59), '2026-12-08'), '2026-12-07');
    expect(dawnDayToShow(DateTime.utc(2026, 12, 8, 8, 0), '2026-12-08'), '2026-12-08');
    expect(dawnDayToShow(DateTime.utc(2026, 3, 1, 7), '2026-03-01'), '2026-02-28');
    expect(campfireOpen(DateTime.utc(2026, 12, 8, 20, 29), '2026-12-08'), isFalse);
    expect(campfireOpen(DateTime.utc(2026, 12, 8, 20, 30), '2026-12-08'), isTrue);
  });

  test('gates follow the camp clock, not the device clock', () {
    // Istanbul phone at 20:30 (17:30 UTC), Singapore camp (+480): already 01:30 next day there.
    final device = DateTime.utc(2026, 12, 8, 17, 30);
    final camp = campClock(device, 480);
    expect(camp, DateTime.utc(2026, 12, 9, 1, 30));
    // Synced before camp midnight: the stale camp day must not get a recap built from reset state.
    expect(campfireOpen(camp, '2026-12-08'), isFalse);
    expect(campfireOpen(camp, '2026-12-09'), isFalse); // 01:30 at camp
    expect(campClock(device, null), device); // no city yet: device clock
  });

  test('day counts ignore DST (23-hour spring-forward day)', () {
    expect(daysBetween('2026-03-28', '2026-03-30'), 2);
    expect(daysBetween('2026-10-24', '2026-10-26'), 2);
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

  test('a second concurrent open does not duplicate the letter', () async {
    final a = await fresh();
    await Future.wait([a.getOrRender('2026-12-08', 'dawn', (_) => 'x'), a.getOrRender('2026-12-08', 'dawn', (_) => 'x')]);
    expect(a.all().length, 1);
  });

  test('unread badge clears on open', () async {
    final a = await fresh();
    await a.getOrRender('2026-12-08', 'dawn', (_) => 'x');
    expect(a.isRead('2026-12-08', 'dawn'), isFalse);
    await a.markRead('2026-12-08', 'dawn');
    expect(a.isRead('2026-12-08', 'dawn'), isTrue);
  });
}
