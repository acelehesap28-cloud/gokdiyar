import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'grammar.dart';

class ArchivedLetter {
  const ArchivedLetter(this.day, this.kind, this.text);
  final String day; // camp-local yyyy-mm-dd
  final String kind; // dawn | campfire
  final String text; // dawn: the letter; campfire: JSON of the recap
  Map<String, String> toJson() => {'day': day, 'kind': kind, 'text': text};
  factory ArchivedLetter.fromJson(Map<String, dynamic> j) => ArchivedLetter(j['day'] as String, j['kind'] as String, j['text'] as String);
}

/// Letters never expire (spec 04 §1.1): each is written once per camp day and
/// kept, together with the no-repeat memory, on the device.
class LetterArchive {
  LetterArchive(this.prefs);
  final SharedPreferences prefs;
  static const _lettersKey = 'letters_archive_v1';
  static const _memoryKey = 'letters_memory_v1';
  static const _readKey = 'letters_read_v1';

  List<ArchivedLetter> _load() => [
        for (final e in (jsonDecode(prefs.getString(_lettersKey) ?? '[]') as List)) ArchivedLetter.fromJson((e as Map).cast<String, dynamic>()),
      ];

  /// Newest first.
  List<ArchivedLetter> all() => _load()..sort((a, b) => b.day.compareTo(a.day) != 0 ? b.day.compareTo(a.day) : a.kind.compareTo(b.kind));

  ArchivedLetter? find(String day, String kind) => _load().where((l) => l.day == day && l.kind == kind).firstOrNull;

  Memory memory() => Memory.fromJson((jsonDecode(prefs.getString(_memoryKey) ?? '{}') as Map).cast<String, dynamic>());

  /// The stored letter, or renders it once (with the persisted memory) and stores both.
  Future<ArchivedLetter> getOrRender(String day, String kind, String Function(Memory memory) render) async {
    final have = find(day, kind);
    if (have != null) return have;
    final mem = memory();
    final letter = ArchivedLetter(day, kind, render(mem));
    final list = [..._load(), letter];
    await prefs.setString(_memoryKey, jsonEncode(mem.toJson()));
    await prefs.setString(_lettersKey, jsonEncode([for (final l in list) l.toJson()]));
    return letter;
  }

  /// Days since the newest archived letter (0 when there is none or it is today).
  int daysAway(String today) {
    final days = _load().map((l) => l.day).toList()..sort();
    if (days.isEmpty) return 0;
    final d = daysBetween(days.last, today);
    return d < 0 ? 0 : d;
  }

  bool isRead(String day, String kind) => (prefs.getStringList(_readKey) ?? const []).contains('$day|$kind');

  Future<void> markRead(String day, String kind) async {
    final read = {...(prefs.getStringList(_readKey) ?? const <String>[]), '$day|$kind'};
    await prefs.setStringList(_readKey, read.toList());
  }
}

/// The Dawn letter arrives at 08:00 device time (with the notification); before that, yesterday's.
String dawnDayToShow(DateTime deviceNow, String campDay) {
  if (deviceNow.hour >= 8) return campDay;
  final d = DateTime.parse(campDay).subtract(const Duration(days: 1));
  return d.toIso8601String().substring(0, 10);
}

/// Kamp Ateşi opens at 20:30 device time.
bool campfireOpen(DateTime deviceNow) => deviceNow.hour > 20 || (deviceNow.hour == 20 && deviceNow.minute >= 30);
