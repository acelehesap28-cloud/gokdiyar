// Writes build/ornekler.html — sample Dawn letters for the founder's reading check
// (approved plan §5.1, G1: 50 Turkish letters, ≥ 90 % natural). Runs only with SAMPLES=1.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/story/grammar.dart';
import 'package:gokdiyar/story/seed.dart';

import '../support/letters.dart';

const _istanbulDecember = ['rain', 'fog', 'rain', 'none', 'fog', 'fog', 'rain', 'clear_night', 'none', 'wind', 'rain', 'fog', 'frost', 'rain'];

String _page(List<(String, int, String, String)> letters) {
  final b = StringBuffer('<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      '<title>Selin\'in Şafak mektupları — örnekler</title><style>body{font:16px/1.55 Georgia,serif;max-width:40rem;margin:0 auto;padding:1rem;background:#f3ead8;color:#2a211a}'
      'article{background:#fffaf0;border:1px solid #e0d3b8;border-radius:8px;padding:1rem 1.2rem;margin:1rem 0;white-space:pre-wrap}h1{font-size:1.4rem}small{color:#7a6a58}</style></head><body>'
      '<h1>Selin\'in Şafak mektupları — örnek okuma</h1><p>Her mektup bir sonraki günün mektubu; tekrar belleği gerçek oyundaki gibi çalışıyor. '
      'Doğal gelmeyen cümleleri numarasıyla yazman yeterli.</p>');
  for (final (lang, n, tags, text) in letters) {
    b.write('<article><small>#$n · ${lang.toUpperCase()} · $tags</small>\n\n${const HtmlEscape().convert(text)}</article>');
  }
  return (b..write('</body></html>')).toString();
}

void main() {
  test('sample letters page', () {
    if (Platform.environment['SAMPLES'] != '1') return;
    final out = <(String, int, String, String)>[];
    for (final (lang, count) in [('tr', 50), ('en', 10)]) {
      final g = loadGrammar('selin/dawn.$lang.json');
      final mem = Memory();
      final rng = Rng('samples-$lang');
      for (var d = 0; d < count; d++) {
        final day = DateTime(2026, 12, 8).add(Duration(days: d)).toIso8601String().substring(0, 10);
        final weather = _istanbulDecember[d % _istanbulDecember.length];
        final tags = <String>{
          weather,
          if (d < 7) 'first_week',
          if (rng.next(3) == 0) 'witness',
          if (d > 9 && rng.next(4) == 0) 'tarnish',
          if (d == 20) 'away',
          if (weather == 'fog') 'ps_fog' else if (weather == 'rain') 'ps_rain' else if (weather == 'clear_night') 'ps_star' else 'ps_none',
        };
        final text = g.expand('root', syntheticDawn(lang, tags, day: d + 1), mem, Rng('sample|$day|dawn'), day);
        out.add((lang, d + 1, tags.join(', '), text));
      }
    }
    Directory('build').createSync(recursive: true);
    File('build/ornekler.html').writeAsStringSync(_page(out));
  });
}
