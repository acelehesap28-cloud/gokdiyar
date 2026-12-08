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

  final _inFlight = <String, Future<ArchivedLetter>>{};

  /// The stored letter, or renders it once (with the persisted memory) and stores both.
  /// Concurrent calls for the same (day, kind) share one write.
  Future<ArchivedLetter> getOrRender(String day, String kind, String Function(Memory memory) render) =>
      _inFlight.putIfAbsent('$day|$kind', () => _getOrRender(day, kind, render).whenComplete(() {
        _inFlight.remove('$day|$kind'); // block body: returning the removed Future would make it await itself
      }));$day|$kind')));

  Future<ArchivedLetter> _getOrRender(String day, String kind, String Function(Memory memory) render) async {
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

/// The camp's wall clock as a UTC DateTime whose fields read as camp-local time.
/// [offsetMin] comes from sync (camp city minus UTC); null (no city yet) → the device clock.
DateTime campClock(DateTime deviceNow, int? offsetMin) =>
    offsetMin == null ? deviceNow : deviceNow.toUtc().add(Duration(minutes: offsetMin));

String _ymd(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// The Dawn letter arrives at 08:00 camp time; before that, yesterday's.
String dawnDayToShow(DateTime campNow, String campDay) {
  if (campNow.hour >= 8) return campDay;
  return _ymd(DateTime.parse('${campDay}T00:00:00Z').subtract(const Duration(days: 1)));
}

/// Kamp Ateşi opens at 20:30 camp time, and only for the camp day the state was synced for
/// (after camp midnight the harvest has reset, so a recap would be wrong).
bool campfireOpen(DateTime campNow, String campDay) =>
    _ymd(campNow) == campDay && (campNow.hour > 20 || (campNow.hour == 20 && campNow.minute >= 30));
