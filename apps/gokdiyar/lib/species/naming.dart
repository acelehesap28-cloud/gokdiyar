// Client mirror of server/src/names (plan 1D Task 3): the guided name builder
// for the live preview and the free-text checks that keep the submit button
// off. The server stays the judge; these only save a round trip.

import 'dart:convert';

import '../story/banned.dart';
import 'catalog.dart';

/// FNV-1a over UTF-8 bytes, 32-bit (same as the server's fnv1a32).
int fnv1a32(String s) {
  var h = 0x811c9dc5;
  for (final b in utf8.encode(s)) {
    h ^= b;
    h = (h * 0x01000193) & 0xffffffff;
  }
  return h;
}

String _trLower(String s) => s.replaceAll('İ', 'i').replaceAll('I', 'ı').toLowerCase();
String _trUpper(String s) => s.replaceAll('i', 'İ').replaceAll('ı', 'I').toUpperCase();

/// Each word: first letter upper case, the rest lower case, Turkish rules (server trTitle).
String nameTitle(String s) => s.split(' ').map((w) {
      final r = w.runes.toList();
      if (r.isEmpty) return '';
      return _trUpper(String.fromCharCode(r.first)) + _trLower(String.fromCharCodes(r.skip(1)));
    }).join(' ');

/// Trimmed, with runs of whitespace collapsed to one space.
String tidyName(String s) => s.trim().replaceAll(RegExp(r'\s+'), ' ');

/// The guided name for epithet [i] (0–4): Title-case genus + lower-case epithet.
/// Null while the catalog lacks the morphemes.
String? guidedName(SpeciesCatalog c, SpeciesInfo s, int i) {
  final genus = c.genusOf(s);
  if (genus == null || i < 0 || i >= s.epithets.length) return null;
  return '${nameTitle(genus)} ${_trLower(s.epithets[i])}';
}

enum FreeName { ok, invalid, blocked }

const minNameLen = 3, maxNameLen = 28;
final _allowed = RegExp(r'^[A-Za-zÇĞİÖŞÜçğıöşü]+([ -][A-Za-zÇĞİÖŞÜçğıöşü]+)*$');

/// Length (code points), charset and the game's own banned wording.
FreeName checkFreeName(String raw) {
  final t = tidyName(raw);
  final n = t.runes.length;
  if (n < minNameLen || n > maxNameLen || !_allowed.hasMatch(t)) return FreeName.invalid;
  if (bannedIn(_trLower(t)) != null) return FreeName.blocked;
  return FreeName.ok;
}
