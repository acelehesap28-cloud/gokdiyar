/// Two species in the shape of content/species/catalog.v1.json (real morphemes
/// and epithets for these two, so guided names match the server's).
const testCatalog = {
  'version': 1,
  'morphemes': {
    'genus': {
      'moth': ['nebulepis', 'pruinaria', 'umbrapsyche', 'rorilla'],
      'lichen': ['flabellichen', 'petraflabra', 'lumicrusta', 'rorimantia'],
    },
    'epithet': [],
    'fallbackEpithet': ['ignota', 'incognita', 'innominata', 'nova', 'quaesita', 'silens'],
  },
  'species': [
    {
      'id': 'breathing-fan-lichen',
      'kind': 'flora',
      'bodyPlan': 'lichen',
      'weather': 'fog',
      'rarity': 'common',
      'art': 'draft',
      'epithets': ['respirans', 'flabellata', 'corallina', 'humida', 'patens'],
      'text': {
        'tr': {'habitat': 'Islak bazalt kayalar', 'note': 'Sis gelince yelpazeleri açılıyor.'},
        'en': {'habitat': 'Wet basalt boulders', 'note': 'When the fog comes in, the fans unfold.'},
      },
    },
    {
      'id': 'constellation-moth',
      'kind': 'fauna',
      'bodyPlan': 'moth',
      'weather': 'clear_night',
      'rarity': 'rare',
      'art': 'approved',
      'epithets': ['astrifera', 'constellata', 'sideralis', 'velutina', 'quieta'],
      'text': {
        'tr': {'habitat': 'Kıyıdaki açık renk taşlar', 'note': 'Kanatlarında benekler var.'},
        'en': {'habitat': 'Pale stones on the shore', 'note': 'Its wings are speckled.'},
      },
    },
  ],
};
