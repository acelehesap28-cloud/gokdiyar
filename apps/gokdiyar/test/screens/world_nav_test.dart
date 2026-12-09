import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/screens/globe_screen.dart';
import 'package:gokdiyar/screens/header_buttons.dart';
import 'package:gokdiyar/screens/map_screen.dart';
import 'package:gokdiyar/story/banned.dart';
import 'package:gokdiyar/world/world_flags.dart';

import '../support/world_host.dart';

const _newKeys = ['mapTitle', 'globeTitle', 'mapCampHint', 'globeEchoMine', 'globeMistcoast'];

void main() {
  test('the world art is not approved yet: the buttons ship hidden', () {
    expect(kWorldArtApproved, isFalse);
  });

  testWidgets('art not approved: no map or globe button in the header', (t) async {
    await t.pumpWidget(await worldHost(() => const Scaffold(body: HeaderButtons())));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('open-atlas')), findsOneWidget);
    expect(find.byKey(const Key('open-map')), findsNothing);
    expect(find.byKey(const Key('open-globe')), findsNothing);
  });

  testWidgets('art approved: the map button opens the camp map', (t) async {
    await t.pumpWidget(await worldHost(() => const Scaffold(body: HeaderButtons()), worldApproved: true));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('open-map')));
    await t.pumpAndSettle();
    expect(find.byType(MapScreen), findsOneWidget);
  });

  testWidgets('art approved: the globe button opens the planet', (t) async {
    await t.pumpWidget(await worldHost(() => const Scaffold(body: HeaderButtons()), worldApproved: true));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('open-globe')));
    await t.pumpAndSettle();
    expect(find.byType(GlobeScreen), findsOneWidget);
  });

  test('the new map and globe strings exist in TR and EN and use no banned wording', () {
    for (final f in ['lib/l10n/app_tr.arb', 'lib/l10n/app_en.arb']) {
      final arb = jsonDecode(File(f).readAsStringSync()) as Map<String, dynamic>;
      for (final k in _newKeys) {
        final v = arb[k];
        expect(v, isA<String>(), reason: '$f $k');
        expect((v as String).trim(), isNotEmpty, reason: '$f $k');
        expect(bannedIn(v), isNull, reason: '$f $k');
      }
    }
  });
}
