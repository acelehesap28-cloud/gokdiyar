/// Two species in the shape of content/species/catalog.v1.json.
const testCatalog = {
  'version': 1,
  'morphemes': {'genus': {}, 'epithet': [], 'fallbackEpithet': []},
  'species': [
    {
      'id': 'breathing-fan-lichen',
      'kind': 'flora',
      'bodyPlan': 'lichen',
      'weather': 'fog',
      'rarity': 'common',
      'art': 'draft',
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
      'rarity': 'common',
      'art': 'approved',
      'text': {
        'tr': {'habitat': 'Kıyıdaki açık renk taşlar', 'note': 'Kanatlarında benekler var.'},
        'en': {'habitat': 'Pale stones on the shore', 'note': 'Its wings are speckled.'},
      },
    },
  ],
};
