// Wording the game never uses (spec 00 §2.4 / 04 §0 rule 5): no loss, streak,
// guilt or hurry pressure, and no description of the crew's faces. Patterns
// match whole words or stems at Unicode letter boundaries (Dart's \b ignores
// Turkish letters), so ordinary words ("serin", "bu yüzden", "yüzüncü",
// "closer", "surface") pass.

const _l = r'\p{L}';

/// Whole word.
RegExp _word(String core) => RegExp('(?<!$_l)(?:$core)(?!$_l)', caseSensitive: false, unicode: true);

/// Word start (any ending).
RegExp _stem(String core) => RegExp('(?<!$_l)(?:$core)', caseSensitive: false, unicode: true);

final pressureWords = <RegExp>[
  _stem('kaybet|kaybed'),
  _word('seri|seriyi|serisi|serini|serine'),
  _word('son şans'),
  _stem('acele'),
  _stem('kaçır'),
  _word('lose|losing'),
  _stem('streak'),
  _word('last chance'),
  _stem('hurry'),
  _word('miss out|missing out'),
  _word('expire|expires'),
];

final faceWords = <RegExp>[
  _word('yüzü|yüzünü|yüzünde|yüzüne'), // not "yüzünden" (also "because of")
  _stem('gözleri'),
  _word('(her|his|their) (face|eyes)'),
];

/// The first banned pattern found in [text], or null.
String? bannedIn(String text) {
  for (final r in [...pressureWords, ...faceWords]) {
    if (r.hasMatch(text)) return r.pattern;
  }
  return null;
}
