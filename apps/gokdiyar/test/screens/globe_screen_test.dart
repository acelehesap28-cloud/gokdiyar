import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/quality/tier.dart';
import 'package:gokdiyar/screens/globe_screen.dart';
import 'package:gokdiyar/world/globe_view.dart';

import '../support/world_host.dart';

const _cities = [
  ('ist', 41.01, 28.98, 'fog'),
  ('ank', 39.93, 32.86, 'rain'),
  ('izm', 38.42, 27.14, 'clear_night'),
  ('ant', 36.90, 30.70, null),
  ('sgp', 1.35, 103.82, 'rain'),
];

Map<String, dynamic> skyJson() => {
      'at': 1796638200000,
      'cities': [
        for (final c in _cities) {'id': c.$1, 'lat': c.$2, 'lon': c.$3, 'type': c.$4},
      ],
    };

GlobeView globe(WidgetTester t) => t.widget<GlobeView>(find.byType(GlobeView));

void main() {
  testWidgets('sky unavailable: the globe still renders, no echoes, no dialog', (t) async {
    await t.pumpWidget(await worldHost(() => const GlobeScreen()));
    await t.pumpAndSettle();
    expect(served, contains('/v1/sky'));
    expect(find.byType(GlobeView), findsOneWidget);
    expect(globe(t).echoes, isEmpty);
    expect(find.byType(AlertDialog), findsNothing);
    expect(find.byKey(const Key('globe-echo-mine')), findsNothing);
    expect(globeShaderLoads, 1);
    expect(find.byKey(const Key('globe-still')), findsOneWidget); // shader failed: still globe
  });

  testWidgets('sky echoes: one per city, the player\'s own city marked', (t) async {
    await t.pumpWidget(await worldHost(() => const GlobeScreen(), sky: skyJson()));
    await t.pumpAndSettle();
    final echoes = globe(t).echoes;
    expect(echoes.length, _cities.length);
    expect(echoes.where((e) => e.mine).single.lat, 41.01); // fixture player camps in ist
    expect(find.byKey(const Key('globe-echo-mine')), findsOneWidget);
  });

  testWidgets('the Mistcoast marker is on the globe, facing us when it opens', (t) async {
    await t.pumpWidget(await worldHost(() => const GlobeScreen()));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('globe-mistcoast')), findsOneWidget);
    expect(t.widget<Opacity>(find.byKey(const Key('globe-mistcoast'))).opacity, greaterThan(0.5));
    expect(find.text('Sis Kıyısı'), findsOneWidget);
  });

  testWidgets('dragging turns the globe', (t) async {
    await t.pumpWidget(await worldHost(() => const GlobeScreen()));
    await t.pumpAndSettle();
    final before = globe(t).yaw;
    await t.drag(find.byKey(const Key('globe-drag')), const Offset(-120, 0));
    await t.pumpAndSettle();
    expect(globe(t).yaw, isNot(closeTo(before, 1e-6)));
    expect(globe(t).yaw, greaterThan(before)); // dragging left brings the east into view
  });

  testWidgets('reduced motion: the globe does not turn by itself', (t) async {
    await t.pumpWidget(await worldHost(() => const GlobeScreen()));
    await t.pumpAndSettle();
    final still = globe(t).yaw;
    await t.pump(const Duration(seconds: 3));
    expect(globe(t).yaw, still);
  });

  testWidgets('with motion it turns one revolution in 90 s, eastward', (t) async {
    await t.pumpWidget(await worldHost(() => const GlobeScreen(), disableAnimations: false));
    await t.pump();
    await t.pump();
    await t.pump(const Duration(milliseconds: 100));
    expect(find.byType(GlobeView), findsOneWidget);
    final a = globe(t).yaw;
    for (var i = 0; i < 60; i++) {
      await t.pump(const Duration(milliseconds: 34));
    }
    final b = globe(t).yaw;
    expect(a - b, closeTo(60 * 0.034 * globeSpinRadPerSecond, 0.01));
  });

  testWidgets('Low tier still runs the globe shader (at 0.5 scale with uLow)', (t) async {
    await t.pumpWidget(await worldHost(() => const GlobeScreen(tier: QualityTier.low)));
    await t.pumpAndSettle();
    expect(globe(t).tier, QualityTier.low);
    expect(globeShaderLoads, 1);
  });
}
