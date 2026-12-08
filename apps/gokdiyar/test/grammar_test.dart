import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/story/context.dart';
import 'package:gokdiyar/story/grammar.dart';
import 'package:gokdiyar/story/seed.dart';
import 'package:gokdiyar/story/tr_morph.dart';

Grammar g(Map<String, dynamic> rules, {String lang = 'tr'}) => Grammar.fromJson({'id': 't', 'lang': lang, 'rules': rules});

final ctx = LetterContext(
  vars: {'city': {'name': const TrName('İzmir')}, 'region': {'name': const TrName('Sis Kıyısı', compound: true)}, 'day': 41},
  tags: {'fog', 'witness'},
);

void main() {
  test('same seed → same text; different seed can differ', () {
    final gr = g({
      'root': [for (var i = 0; i < 20; i++) {'text': 'option $i', 'id': 'o$i'}],
    });
    final a = gr.expand('root', ctx, Memory(), Rng('u|2026-12-08|dawn'), '2026-12-08');
    final b = gr.expand('root', ctx, Memory(), Rng('u|2026-12-08|dawn'), '2026-12-08');
    expect(a, b);
    final others = {for (var d = 1; d < 15; d++) gr.expand('root', ctx, Memory(), Rng('u|2026-12-${d.toString().padLeft(2, '0')}|dawn'), '2026-12-08')};
    expect(others.length, greaterThan(3));
  });

  test('when tags filter options (and !tag excludes)', () {
    final gr = g({
      'w': [
        {'text': 'sis', 'when': ['fog'], 'id': 'a'},
        {'text': 'yağmur', 'when': ['rain'], 'id': 'b'},
        {'text': 'tanıksız sis', 'when': ['fog', '!witness'], 'id': 'c'},
      ],
    });
    for (var i = 0; i < 30; i++) {
      expect(gr.expand('w', ctx, Memory(), Rng('s$i'), '2026-12-08'), 'sis');
    }
  });

  test('fresh options preferred; falls back to the least recently used', () {
    final gr = g({
      'r': [
        {'text': 'A', 'id': 'a'},
        {'text': 'B', 'id': 'b'},
      ],
    });
    final mem = Memory();
    final first = gr.expand('r', ctx, mem, Rng('x'), '2026-12-01');
    final second = gr.expand('r', ctx, mem, Rng('x'), '2026-12-02');
    expect({first, second}, {'A', 'B'});
    // both used; the one used longest ago comes back
    expect(gr.expand('r', ctx, mem, Rng('y'), '2026-12-03'), first);
  });

  test('re-rendering the same day is idempotent', () {
    final gr = g({
      'r': [for (var i = 0; i < 5; i++) {'text': 'T$i', 'id': 't$i'}],
    });
    final mem = Memory();
    final a = gr.expand('r', ctx, mem, Rng('same'), '2026-12-08');
    final b = gr.expand('r', ctx, mem, Rng('same'), '2026-12-08');
    expect(a, b);
  });

  test('memory roundtrip', () {
    final m = Memory()..use('a', '2026-12-01');
    final back = Memory.fromJson(m.toJson());
    expect(back.lastUsed, {'a': '2026-12-01'});
    expect(back.fresh('a', 'body', '2026-12-20'), isFalse);
    expect(back.fresh('a', 'body', '2027-02-01'), isTrue);
    expect(back.fresh('a', 'opening', '2027-01-01'), isTrue);
  });

  test('nested rules, variables and filters (tr)', () {
    final gr = g({
      'root': [{'text': '#greet# {city.name|loc} sabah. {region.name|loc} sis var. Gün {day}.', 'id': 'r'}],
      'greet': [{'text': 'Kaptan,', 'id': 'g'}],
    });
    expect(gr.expand('root', ctx, Memory(), Rng('z'), '2026-12-08'), "Kaptan, İzmir'de sabah. Sis Kıyısı'nda sis var. Gün 41.");
  });

  test('en ignores case filters', () {
    final gr = g({'root': [{'text': 'Morning in {city.name|loc}.', 'id': 'r'}]}, lang: 'en');
    expect(gr.expand('root', ctx, Memory(), Rng('z'), '2026-12-08'), 'Morning in İzmir.');
  });

  test('seeded numbers stay in range', () {
    final gr = g({'root': [{'text': '{n:3-5}', 'id': 'r'}]});
    for (var i = 0; i < 50; i++) {
      expect(int.parse(gr.expand('root', ctx, Memory(), Rng('n$i'), '2026-12-08')), inInclusiveRange(3, 5));
    }
  });

  test('unknown variable or rule throws; case filter on a non-name throws', () {
    expect(() => g({'root': [{'text': '{nope.x}', 'id': 'r'}]}).expand('root', ctx, Memory(), Rng('e'), '2026-12-08'), throwsA(isA<GrammarError>()));
    expect(() => g({'root': [{'text': '#missing#', 'id': 'r'}]}).expand('root', ctx, Memory(), Rng('e'), '2026-12-08'), throwsA(isA<GrammarError>()));
    expect(() => g({'root': [{'text': '{day|loc}', 'id': 'r'}]}).expand('root', ctx, Memory(), Rng('e'), '2026-12-08'), throwsA(isA<GrammarError>()));
  });
}
