import 'package:timezone/timezone.dart' as tz;

enum NotifyKind { dawn, campfire }

class NotifyPrefs {
  const NotifyPrefs({required this.dawn, required this.campfire});
  final bool dawn;
  final bool campfire;
}

class PlannedNotification {
  const PlannedNotification(this.time, this.kind);
  final tz.TZDateTime time;
  final NotifyKind kind;
}

/// Spec §2.4 hard limits: at most two a day (Şafak, Kamp Ateşi), nothing in
/// quiet hours 22:00–08:00. Şafak is 08:00 (07:30 would fall in quiet hours).
const dawnAt = (hour: 8, minute: 0);
const campfireAt = (hour: 20, minute: 30);
bool isQuietHour(int hour) => hour >= 22 || hour < 8;

/// The next 7 days of notifications in [loc], after [now].
List<PlannedNotification> plannedNotifications(tz.TZDateTime now, tz.Location loc, NotifyPrefs p) {
  final out = <PlannedNotification>[];
  final local = tz.TZDateTime.from(now, loc);
  for (var d = 0; d <= 7; d++) {
    final day = DateTime(local.year, local.month, local.day + d);
    void add(bool on, ({int hour, int minute}) at, NotifyKind kind) {
      if (!on) return;
      final t = tz.TZDateTime(loc, day.year, day.month, day.day, at.hour, at.minute);
      if (t.isAfter(now) && t.difference(now).inDays <= 7 && !isQuietHour(t.hour)) out.add(PlannedNotification(t, kind));
    }

    add(p.dawn, dawnAt, NotifyKind.dawn);
    add(p.campfire, campfireAt, NotifyKind.campfire);
  }
  // Never more than two on one local day (a DST shift can't push a third in).
  out.sort((a, b) => a.time.compareTo(b.time));
  final perDay = <String, int>{};
  final kept = <PlannedNotification>[];
  for (final n in out) {
    final key = '${n.time.year}-${n.time.month}-${n.time.day}';
    final count = (perDay[key] ?? 0) + 1;
    perDay[key] = count;
    if (count <= 2) kept.add(n);
  }
  return kept;
}
