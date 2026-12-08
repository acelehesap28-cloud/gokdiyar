import 'dart:ui';

import '../model/sync.dart';
import 'grammar.dart';
import 'letter_context.dart';
import 'seed.dart';

/// Kamp Ateşi v1 (spec 04 §3.6): today's sky, what was gathered, two lines from
/// Selin, tomorrow's likely sky and Lin's note. Choice cards come with crew memory (later).
class CampfireRecap {
  const CampfireRecap({required this.sky, required this.gathered, required this.selin, required this.lin, required this.tomorrow});

  /// Hours of each weather type in the last 24 h, largest first.
  final List<({String type, int hours})> sky;
  final List<Grant> gathered;
  final String selin;
  final String lin;

  /// Weather tag of tomorrow's daytime forecast (fog, rain, …, none, unknown).
  final String tomorrow;
}

CampfireRecap buildCampfire(
  SyncState s, {
  required Grammar selinEvening,
  required Grammar lin,
  required Locale locale,
  required Memory memory,
  required String seed,
  required String today,
  required int daysAway,
}) {
  final ctx = campfireContext(s, locale, daysAway: daysAway);
  final hours = <String, int>{};
  for (final w in s.weather.windows) {
    hours[w.type] = (hours[w.type] ?? 0) + ((w.end - w.start) ~/ 3600000);
  }
  final sky = [for (final e in hours.entries) (type: e.key, hours: e.value)]..sort((a, b) => b.hours.compareTo(a.hours));
  final gathered = [
    ...s.today.harvested,
    if (s.today.drew) ...s.draw.grants,
  ];
  // Tomorrow's daytime: skip the coming night hours of the 18-hour forecast.
  final tomorrow = weatherTag(s.forecast.length > 10 ? s.forecast.sublist(10) : const []);
  return CampfireRecap(
    sky: sky,
    gathered: gathered,
    selin: selinEvening.expand('root', ctx, memory, Rng('$seed|selin'), today),
    lin: lin.expand('root', ctx, memory, Rng('$seed|lin'), today),
    tomorrow: tomorrow,
  );
}
