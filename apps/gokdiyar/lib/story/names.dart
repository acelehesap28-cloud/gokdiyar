// Display names per language for the cities (keyed by server id) and the crew.
import 'tr_morph.dart';

const _cities = <String, Map<String, String>>{
  'tr': {
    'ist': 'İstanbul', 'ank': 'Ankara', 'izm': 'İzmir', 'ant': 'Antalya', 'brs': 'Bursa', 'trb': 'Trabzon', 'erz': 'Erzurum',
    'dyb': 'Diyarbakır', 'kny': 'Konya', 'brg': 'Bergen', 'dxb': 'Dubai', 'lon': 'Londra', 'sin': 'Singapur',
  },
  'en': {
    'ist': 'Istanbul', 'ank': 'Ankara', 'izm': 'Izmir', 'ant': 'Antalya', 'brs': 'Bursa', 'trb': 'Trabzon', 'erz': 'Erzurum',
    'dyb': 'Diyarbakir', 'kny': 'Konya', 'brg': 'Bergen', 'dxb': 'Dubai', 'lon': 'London', 'sin': 'Singapore',
  },
};

String cityName(String id, String lang) => _cities[lang]?[id] ?? _cities['en']![id] ?? id;

/// The planet region of the slice.
TrName regionName(String lang) => lang == 'tr' ? const TrName('Sis Kıyısı', compound: true) : const TrName('Mistcoast');

const crew = {
  'cartographer': TrName('Selin'),
  'botanist': TrName('Amara'),
  'scout': TrName('Mateo'),
  'cook': TrName('Lin'),
};
