// Turkish case suffixes for names inserted into letters (spec 04 §3.7).
// Covers proper nouns (apostrophe, no consonant softening) and compound
// names ending in the 3rd-person possessive, which take "n" before the case
// suffix (Sis Kıyısı'nda, Fenerböceği'ni). Common nouns are written already
// inflected in the content; numbers are never suffixed through this.

enum TrCase { acc, dat, loc, abl, gen, ins }

/// A name plus whether it is a possessive compound (izafet).
class TrName {
  const TrName(this.text, {this.compound = false});
  final String text;
  final bool compound;
  @override
  String toString() => text;
}

const _vowels = 'aıoueiöüâîû';
const _voiceless = 'çfhkpsşt';

String _lowerTr(String s) => s.replaceAll('I', 'ı').replaceAll('İ', 'i').toLowerCase();

/// The last vowel decides harmony: back/front and rounded/unrounded.
({bool front, bool round}) _harmony(String word) {
  final w = _lowerTr(word);
  for (var i = w.length - 1; i >= 0; i--) {
    final c = w[i];
    if (!_vowels.contains(c)) continue;
    return switch (c) {
      'a' || 'â' || 'ı' => (front: false, round: false),
      'o' || 'u' || 'û' => (front: false, round: true),
      'e' || 'i' || 'î' => (front: true, round: false),
      _ => (front: true, round: true), // ö ü
    };
  }
  return (front: true, round: false); // no vowel: default to front unrounded
}

/// Four-way vowel: ı i u ü.
String _i4(({bool front, bool round}) h) => h.front ? (h.round ? 'ü' : 'i') : (h.round ? 'u' : 'ı');

/// Two-way vowel: a e.
String _a2(({bool front, bool round}) h) => h.front ? 'e' : 'a';

/// [word] with the [c] case suffix; an apostrophe separates proper names.
String trSuffix(String word, TrCase c, {bool proper = true, bool compound = false}) {
  final w = _lowerTr(word);
  final last = w.isEmpty ? '' : w[w.length - 1];
  final endsVowel = _vowels.contains(last);
  final voiceless = _voiceless.contains(last);
  final h = _harmony(word);
  final i = _i4(h), a = _a2(h);
  final d = voiceless ? 't' : 'd';
  final String s = switch (c) {
    TrCase.acc => compound ? 'n$i' : (endsVowel ? 'y$i' : i),
    TrCase.dat => compound ? 'n$a' : (endsVowel ? 'y$a' : a),
    TrCase.loc => compound ? 'nd$a' : (endsVowel ? 'd$a' : '$d$a'),
    TrCase.abl => compound ? 'nd${a}n' : (endsVowel ? 'd${a}n' : '$d${a}n'),
    TrCase.gen => endsVowel ? 'n$i' 'n' : '$i' 'n',
    TrCase.ins => endsVowel ? 'yl$a' : 'l$a',
  };
  return proper ? "$word'$s" : '$word$s';
}

String trSuffixName(TrName n, TrCase c) => trSuffix(n.text, c, compound: n.compound);
