import 'dart:convert';
import 'dart:io';

import 'package:gokdiyar/story/context.dart';
import 'package:gokdiyar/story/grammar.dart';
import 'package:gokdiyar/story/tr_morph.dart';

/// Grammars straight from content/letters (tests run in apps/gokdiyar).
Grammar loadGrammar(String rel) => Grammar.fromJson(jsonDecode(File('../../content/letters/$rel').readAsStringSync()) as Map<String, dynamic>);

const weatherProfiles = ['fog', 'rain', 'clear_night', 'heat', 'frost', 'wind', 'none', 'unknown'];
const extraProfiles = [
  <String>[], ['witness'], ['tarnish'], ['away'], ['first_week'], ['flask_owned'], ['first_week', 'witness'], ['away', 'flask_owned'],
];
const psProfiles = [['ps_fog'], ['ps_rain'], ['ps_star'], ['ps_none'], ['ps_fog', 'ps_rain']];
const citiesByLang = {
  'tr': ['İstanbul', 'İzmir', 'Trabzon', 'Erzurum', 'Diyarbakır', 'Londra', 'Singapur', 'Dubai', 'Bergen'],
  'en': ['Istanbul', 'Izmir', 'London', 'Singapore', 'Bergen'],
};

LetterContext syntheticDawn(String lang, Set<String> tags, {int day = 41, String? city}) => LetterContext(
      vars: {
        'day': day,
        'city': {'name': TrName(city ?? citiesByLang[lang]!.first)},
        'region': {'name': lang == 'tr' ? const TrName('Sis Kıyısı', compound: true) : const TrName('Mistcoast')},
        'crew': {
          'cartographer': {'first': const TrName('Selin')},
          'botanist': {'first': const TrName('Amara')},
          'scout': {'first': const TrName('Mateo')},
          'cook': {'first': const TrName('Lin')},
        },
        'yield': {'fog_silver': lang == 'tr' ? '8,7' : '8.7', 'rain_glass': lang == 'tr' ? '5,7' : '5.7', 'star_salt': '2'},
        'fog': {'tarnishing': '4'},
      },
      tags: {'morning', ...tags},
    );

int wordCount(String text) => text.split(RegExp(r'\s+')).where((w) => RegExp(r'[\p{L}\d]', unicode: true).hasMatch(w)).length;

/// Spec §3.7: 90–180 words; Turkish is agglutinative, so the same length is ~25 % fewer words (ruling: 65–160).
({int min, int max}) wordRange(String lang) => lang == 'tr' ? (min: 65, max: 160) : (min: 90, max: 180);
