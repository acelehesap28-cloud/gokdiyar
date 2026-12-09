import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/quality/tier.dart';
import 'package:gokdiyar/screens/map_screen.dart';
import 'package:gokdiyar/screens/species_page.dart';

import '../support/world_host.dart';

Finder keyPrefix(String p) => find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key as ValueKey<String>).value.startsWith(p));

void withFind(Map<String, dynamic> sync) => sync['map'] = {
      'version': 1,
      'finds': [
        {'tile': 1, 'speciesId': 'constellation-moth', 'day': '2026-12-08'},
      ],
    };

/// A home with a button that opens the map (so the camp tap has somewhere to go back to).
Widget mapFromHome({QualityTier tier = QualityTier.medium}) => Builder(
      builder: (context) => Scaffold(
        body: Center(
          child: TextButton(
            key: const Key('go-map'),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => MapScreen(tier: tier))),
            child: const Text('home'),
          ),
        ),
      ),
    );

void main() {
  testWidgets('a find sits on its tile with its plate marker; the start reveal plus its neighbours', (t) async {
    await t.pumpWidget(await worldHost(() => const MapScreen(), edit: withFind));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('map-find-1')), findsOneWidget);
    final marker = t.getCenter(find.byKey(const Key('map-find-1')));
    final tile = t.getCenter(find.byKey(const Key('map-tile-1')));
    expect((marker - tile).distance, lessThan(1));
    // {0} + ring 1 + tile 1's outer neighbours 7, 8, 18 (fixture case 2)
    expect(keyPrefix('map-tile-'), findsNWidgets(10));
  });

  testWidgets('tapping a find opens its species page', (t) async {
    await t.pumpWidget(await worldHost(() => const MapScreen(), edit: withFind));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('map-find-1')), warnIfMissed: false);
    await t.pumpAndSettle();
    expect(find.byType(SpeciesPage), findsOneWidget);
  });

  testWidgets('tapping a revealed tile without a find stays on the map', (t) async {
    await t.pumpWidget(await worldHost(() => const MapScreen(), edit: withFind));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('map-tile-3')), warnIfMissed: false);
    await t.pumpAndSettle();
    expect(find.byType(SpeciesPage), findsNothing);
    expect(find.byType(MapScreen), findsOneWidget);
  });

  testWidgets('tapping the camp goes back to the living scene', (t) async {
    await t.pumpWidget(await worldHost(mapFromHome));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('go-map')));
    await t.pumpAndSettle();
    expect(find.byType(MapScreen), findsOneWidget);
    await t.tap(find.byKey(const Key('map-camp')), warnIfMissed: false);
    await t.pumpAndSettle();
    expect(find.byType(MapScreen), findsNothing);
    expect(find.text('home'), findsOneWidget);
  });

  testWidgets('Low tier builds no shader: the still mist image instead', (t) async {
    await t.pumpWidget(await worldHost(() => const MapScreen(tier: QualityTier.low), disableAnimations: false));
    await t.pump();
    await t.pump(const Duration(seconds: 1));
    expect(mapShaderLoads, 0);
    expect(find.byKey(const Key('map-mist-shader')), findsNothing);
    expect(find.byKey(const Key('map-mist-still')), findsOneWidget);
    // the camp glow breathes (a running animation), and nothing throws
    await t.pump(const Duration(seconds: 2));
    expect(t.takeException(), isNull);
  });

  testWidgets('Medium tier asks for the shader; when it fails the still mist shows, no error', (t) async {
    await t.pumpWidget(await worldHost(() => const MapScreen(tier: QualityTier.medium)));
    await t.pumpAndSettle();
    expect(mapShaderLoads, 1);
    expect(find.byKey(const Key('map-mist-still')), findsOneWidget);
    expect(find.byType(AlertDialog), findsNothing);
  });

  testWidgets('no map in sync (older server, or only legacy finds): only the start reveal', (t) async {
    await t.pumpWidget(await worldHost(() => const MapScreen(), edit: (j) => j.remove('map')));
    await t.pumpAndSettle();
    expect(keyPrefix('map-tile-'), findsNWidgets(7));
    expect(keyPrefix('map-find-'), findsNothing);
    expect(find.byKey(const Key('map-camp')), findsOneWidget);
    expect(find.text('Kampa dokun, ateşin başına dön.'), findsOneWidget);
  });
}
