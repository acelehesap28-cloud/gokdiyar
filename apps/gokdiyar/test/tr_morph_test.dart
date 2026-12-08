import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/story/tr_morph.dart';

/// name → [accusative, dative, locative, ablative, genitive, instrumental] suffixes (after the apostrophe).
const golden = <String, List<String>>{
  'İstanbul': ['u', 'a', 'da', 'dan', 'un', 'la'],
  'Ankara': ['yı', 'ya', 'da', 'dan', 'nın', 'yla'],
  'İzmir': ['i', 'e', 'de', 'den', 'in', 'le'],
  'Antalya': ['yı', 'ya', 'da', 'dan', 'nın', 'yla'],
  'Bursa': ['yı', 'ya', 'da', 'dan', 'nın', 'yla'],
  'Trabzon': ['u', 'a', 'da', 'dan', 'un', 'la'],
  'Erzurum': ['u', 'a', 'da', 'dan', 'un', 'la'],
  'Diyarbakır': ['ı', 'a', 'da', 'dan', 'ın', 'la'],
  'Konya': ['yı', 'ya', 'da', 'dan', 'nın', 'yla'],
  'Bergen': ['i', 'e', 'de', 'den', 'in', 'le'],
  'Dubai': ['yi', 'ye', 'de', 'den', 'nin', 'yle'],
  'Londra': ['yı', 'ya', 'da', 'dan', 'nın', 'yla'],
  'Singapur': ['u', 'a', 'da', 'dan', 'un', 'la'],
  'Mehmet': ['i', 'e', 'te', 'ten', 'in', 'le'],
  'Göktürk': ['ü', 'e', 'te', 'ten', 'ün', 'le'],
  'Ufuk': ['u', 'a', 'ta', 'tan', 'un', 'la'],
  'Kâşif': ['i', 'e', 'te', 'ten', 'in', 'le'],
  'Selin': ['i', 'e', 'de', 'den', 'in', 'le'],
  'Mateo': ['yu', 'ya', 'da', 'dan', 'nun', 'yla'],
  'Amara': ['yı', 'ya', 'da', 'dan', 'nın', 'yla'],
  'Lin': ['i', 'e', 'de', 'den', 'in', 'le'],
  'Ödül': ['ü', 'e', 'de', 'den', 'ün', 'le'],
  'Sarp': ['ı', 'a', 'ta', 'tan', 'ın', 'la'],
  'Duru': ['yu', 'ya', 'da', 'dan', 'nun', 'yla'],
  'Güneş': ['i', 'e', 'te', 'ten', 'in', 'le'],
};

/// Compound (izafet) names: the possessive takes "n" before every case suffix.
const compounds = <String, List<String>>{
  'Sis Kıyısı': ['nı', 'na', 'nda', 'ndan', 'nın', 'yla'],
  'Kül Fenerböceği': ['ni', 'ne', 'nde', 'nden', 'nin', 'yle'],
  'Cam Bataklığı': ['nı', 'na', 'nda', 'ndan', 'nın', 'yla'],
  'Yıldız Tepesi': ['ni', 'ne', 'nde', 'nden', 'nin', 'yle'],
  'Bulut Ormanı': ['nı', 'na', 'nda', 'ndan', 'nın', 'yla'],
};

void main() {
  const cases = TrCase.values; // acc, dat, loc, abl, gen, ins
  test('proper names (${golden.length} × 6 cases)', () {
    for (final e in golden.entries) {
      for (var i = 0; i < cases.length; i++) {
        expect(trSuffix(e.key, cases[i]), "${e.key}'${e.value[i]}", reason: '${e.key} ${cases[i]}');
      }
    }
  });

  test('compound names (${compounds.length} × 6 cases)', () {
    for (final e in compounds.entries) {
      for (var i = 0; i < cases.length; i++) {
        expect(trSuffix(e.key, cases[i], compound: true), "${e.key}'${e.value[i]}", reason: '${e.key} ${cases[i]}');
      }
    }
  });

  test('capitals and circumflex vowels count for harmony', () {
    expect(trSuffix('IŞIK', TrCase.loc), "IŞIK'ta");
    expect(trSuffix('KÂŞİF', TrCase.acc), "KÂŞİF'i");
  });

  test('without proper the suffix attaches directly', () {
    expect(trSuffix('Bergen', TrCase.loc, proper: false), 'Bergende');
  });
}
