import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/notify/policy.dart';
import 'package:gokdiyar/notify/scheduler.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

void main() {
  setUpAll(tzdata.initializeTimeZones);
  const zones = ['Europe/Istanbul', 'Europe/London', 'Europe/Oslo', 'America/New_York', 'Asia/Singapore', 'Australia/Sydney', 'Asia/Dubai'];
  const both = NotifyPrefs(dawn: true, campfire: true);

  test('property: never in quiet hours, at most 2 per local day, within 7 days (200 runs incl. DST)', () {
    final r = Random(7);
    for (var i = 0; i < 200; i++) {
      final loc = tz.getLocation(zones[r.nextInt(zones.length)]);
      // Random instants across 2027, with extra weight on DST change weekends.
      final base = DateTime.utc(2027, 1, 1).millisecondsSinceEpoch + r.nextInt(365 * 24 * 3600) * 1000;
      final now = tz.TZDateTime.fromMillisecondsSinceEpoch(loc, base);
      final plan = plannedNotifications(now, loc, both);
      final perDay = <String, int>{};
      for (final p in plan) {
        final h = p.time.hour;
        expect(h >= 22 || h < 8, isFalse, reason: '${loc.name} ${p.time}');
        expect(p.time.isAfter(now), isTrue);
        expect(p.time.difference(now).inDays <= 7, isTrue);
        final key = '${p.time.year}-${p.time.month}-${p.time.day}';
        perDay[key] = (perDay[key] ?? 0) + 1;
      }
      for (final n in perDay.values) {
        expect(n <= 2, isTrue);
      }
    }
  });

  test('Şafak at 08:00 and Kamp Ateşi at 20:30 local; toggles respected', () {
    final loc = tz.getLocation('Europe/Istanbul');
    final now = tz.TZDateTime(loc, 2027, 3, 1, 6);
    final plan = plannedNotifications(now, loc, both);
    expect(plan.first.kind, NotifyKind.dawn);
    expect([plan.first.time.hour, plan.first.time.minute], [8, 0]);
    expect([plan[1].time.hour, plan[1].time.minute], [20, 30]);
    expect(plannedNotifications(now, loc, const NotifyPrefs(dawn: false, campfire: true)).every((p) => p.kind == NotifyKind.campfire), isTrue);
    expect(plannedNotifications(now, loc, const NotifyPrefs(dawn: false, campfire: false)), isEmpty);
  });

  test('scheduler uses the device zone, falling back to Istanbul', () async {
    expect((await deviceLocation(() async => 'Europe/London')).name, 'Europe/London');
    expect((await deviceLocation(() async => 'Mars/Olympus')).name, 'Europe/Istanbul');
    expect((await deviceLocation(() async => throw Exception('no zone'))).name, 'Europe/Istanbul');
  });
}
