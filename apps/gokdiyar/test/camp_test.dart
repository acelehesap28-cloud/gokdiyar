import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/app/game_controller.dart';
import 'package:gokdiyar/app/providers.dart';
import 'package:gokdiyar/l10n/app_localizations.dart';
import 'package:gokdiyar/net/api.dart';
import 'package:gokdiyar/net/auth.dart';
import 'package:gokdiyar/net/queue.dart';
import 'package:gokdiyar/screens/camp.dart';
import 'package:gokdiyar/screens/refusals.dart';
import 'package:gokdiyar/species/catalog.dart';
import 'package:gokdiyar/story/banned.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support/species.dart';

class FakeTokens implements TokenSource {
  @override
  Future<String> idToken({bool refresh = false}) async => 'id';
  @override
  Future<String> appCheckToken({bool refresh = false}) async => 'ac';
}

/// Every /v1/act body the last [camp] sent.
final sentBodies = <Map<String, dynamic>>[];

Future<(Widget, List<String>)> camp({
  Locale locale = const Locale('tr'),
  void Function(Map<String, dynamic> sync)? edit,
  String? refuse,
  bool actDown = false,
}) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  final acts = <String>[];
  sentBodies.clear();
  final sync = jsonDecode(File('test/fixtures/sync_established.json').readAsStringSync()) as Map<String, dynamic>;
  edit?.call(sync);
  final client = MockClient((r) async {
    if (r.url.path == '/v1/act') {
      final body = jsonDecode(r.body) as Map<String, dynamic>;
      acts.add(body['type'] as String);
      sentBodies.add(body);
      if (actDown) throw http.ClientException('offline');
      await Future<void>.delayed(const Duration(milliseconds: 50)); // a slow network
      if (refuse != null) return http.Response(jsonEncode({'error': refuse}), 409);
      return http.Response(jsonEncode({'grants': [], 'from': 0, 'to': 0}), 200);
    }
    return http.Response(jsonEncode(sync), 200, headers: {'content-type': 'application/json; charset=utf-8'});
  });
  final api = Api(Uri.parse('https://api.test'), FakeTokens(), client);
  final w = ProviderScope(
    overrides: [
      apiProvider.overrideWithValue(api),
      queueProvider.overrideWithValue(IntentQueue(prefs, api)),
      prefsProvider.overrideWithValue(prefs),
      speciesCatalogProvider.overrideWith((ref) async => SpeciesCatalog.fromJson(testCatalog)),
    ],
    child: MaterialApp(
      locale: locale,
      localizationsDelegates: const [AppLocalizations.delegate, GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
      supportedLocales: AppLocalizations.supportedLocales,
      home: Consumer(builder: (context, ref, _) {
        if (ref.watch(gameProvider).state == null) {
          scheduleMicrotask(() => ref.read(gameProvider.notifier).refresh(force: true));
          return const SizedBox();
        }
        return const Scaffold(body: SingleChildScrollView(child: CampPanel()));
      }),
    ),
  );
  return (w as Widget, acts);
}

void main() {
  testWidgets('double tap sends claim_jars once', (t) async {
    final (w, acts) = await camp();
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    final claim = find.byKey(const Key('claim-jars'));
    expect(claim, findsOneWidget);
    await t.tap(claim);
    await t.pump();
    await t.tap(claim);
    await t.pumpAndSettle();
    expect(acts.where((a) => a == 'claim_jars'), hasLength(1));
  });

  testWidgets('material names and amounts show in Turkish', (t) async {
    final (w, _) = await camp();
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    expect(find.textContaining('Sis Gümüşü'), findsWidgets);
    expect(find.textContaining('Yağmur Camı'), findsWidgets);
  });

  testWidgets('currency footnote wherever a currency shows', (t) async {
    final (w, _) = await camp(locale: const Locale('en'));
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    expect(find.textContaining('S£'), findsWidgets);
    expect(find.textContaining('In-game unit, no cash value'), findsOneWidget);
  });

  void offerDiscovery(Map<String, dynamic> j) {
    j['discovery'] = {'availableToday': true, 'today': null};
  }

  testWidgets('an offered discovery: "Bak" sends {"type":"discover"}', (t) async {
    final (w, _) = await camp(edit: offerDiscovery);
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    expect(find.text('Sisin içinde bir şey kıpırdıyor.'), findsOneWidget); // fixture weather is fog
    await t.ensureVisible(find.widgetWithText(FilledButton, 'Bak'));
    await t.tap(find.widgetWithText(FilledButton, 'Bak'));
    await t.pumpAndSettle();
    expect(sentBodies.single, {'type': 'discover'});
  });

  testWidgets('the offer reads differently in EN and under rain', (t) async {
    final (w, _) = await camp(
      locale: const Locale('en'),
      edit: (j) {
        offerDiscovery(j);
        (j['weather'] as Map)['current'] = 'rain';
      },
    );
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    expect(find.text('Something is stirring under the rain.'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Take a look'), findsOneWidget);
  });

  testWidgets('nothing offered and nothing found today: no discovery card', (t) async {
    final (w, _) = await camp(edit: (j) => j['discovery'] = {'availableToday': false, 'today': null});
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    expect(find.byKey(const Key('discovery-card')), findsNothing);
  });

  testWidgets('today\'s find without a plate shows a calm paper placeholder with the habitat', (t) async {
    final (w, _) = await camp();
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    expect(find.byKey(const Key('discovery-card')), findsOneWidget);
    expect(find.byKey(const Key('species-placeholder')), findsOneWidget);
    expect(find.text('Islak bazalt kayalar'), findsWidgets);
    expect(find.text('Lumenara solgun'), findsWidgets);
    expect(find.text('Bunu ilk bulan sensin.'), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('discovery-open')));
    await t.tap(find.byKey(const Key('discovery-open')));
    await t.pumpAndSettle();
    expect(find.textContaining('yelpazeleri açılıyor'), findsOneWidget); // the note, on the plate page
  });

  testWidgets('a survey row has two sell buttons with the premium price; Akademi sends sell_survey', (t) async {
    final (w, _) = await camp();
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    const id = '55d73f53-293c-4061-87e2-00fca2af0816';
    // quotes 1800 S£ minor / 2730 A€ minor, premium 5000 bp → ×1.5
    expect(find.text("Sterlin Cemiyeti'ne sat · 27,00 S£"), findsOneWidget);
    expect(find.text("Euro Akademisi'ne sat · 40,95 A€"), findsOneWidget);
    expect(find.text('Keşifler yakında.'), findsNothing);
    await t.ensureVisible(find.byKey(const Key('sell-$id-academy')));
    await t.tap(find.byKey(const Key('sell-$id-academy')));
    await t.pumpAndSettle();
    final b = sentBodies.single;
    expect(b['type'], 'sell_survey');
    expect(b['surveyId'], id);
    expect(b['patron'], 'academy');
  });

  testWidgets('no surveys: the new empty line', (t) async {
    final (w, _) = await camp(locale: const Locale('en'), edit: (j) => j['surveys'] = []);
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    expect(find.text('No surveys yet — each discovery brings one.'), findsOneWidget);
  });

  testWidgets('offline: a queued discover disables "Bak" with a calm note and is never queued twice', (t) async {
    final (w, _) = await camp(edit: offerDiscovery, actDown: true);
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    await t.ensureVisible(find.widgetWithText(FilledButton, 'Bak'));
    await t.tap(find.widgetWithText(FilledButton, 'Bak'));
    await t.pumpAndSettle();
    expect(t.widget<FilledButton>(find.widgetWithText(FilledButton, 'Bak')).onPressed, isNull);
    expect(find.text('Bağlantı gelince bakacağız.'), findsOneWidget);
    await t.tap(find.widgetWithText(FilledButton, 'Bak'), warnIfMissed: false);
    await t.pumpAndSettle();
    final prefs = await SharedPreferences.getInstance();
    final queued = (jsonDecode(prefs.getString('intent_queue_v1') ?? '[]') as List).where((i) => (i as Map)['body']['type'] == 'discover');
    expect(queued, hasLength(1));
  });

  testWidgets('offline: the queued-discover note reads natively in English', (t) async {
    final (w, _) = await camp(edit: offerDiscovery, actDown: true, locale: const Locale('en'));
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    await t.ensureVisible(find.widgetWithText(FilledButton, 'Take a look'));
    await t.tap(find.widgetWithText(FilledButton, 'Take a look'));
    await t.pumpAndSettle();
    expect(find.text("We'll look once we're back online."), findsOneWidget);
  });

  testWidgets('refusal DISCOVERY_DONE_TODAY shows its Turkish text', (t) async {
    final (w, _) = await camp(edit: offerDiscovery, refuse: 'DISCOVERY_DONE_TODAY');
    await t.pumpWidget(w);
    await t.pumpAndSettle();
    await t.ensureVisible(find.widgetWithText(FilledButton, 'Bak'));
    await t.tap(find.widgetWithText(FilledButton, 'Bak'));
    await t.pumpAndSettle();
    expect(find.text('Bugünkü keşfini yaptın; yarın çevrede yine bir şey kıpırdar.'), findsOneWidget);
  });

  test('no ARB string uses pressure, loss or face wording', () {
    for (final f in ['lib/l10n/app_tr.arb', 'lib/l10n/app_en.arb']) {
      final arb = jsonDecode(File(f).readAsStringSync()) as Map<String, dynamic>;
      for (final e in arb.entries.where((e) => !e.key.startsWith('@') && e.value is String)) {
        expect(bannedIn(e.value as String), isNull, reason: '$f ${e.key}');
      }
    }
  });

  test('every server ErrorCode has its own refusal text (not the generic one)', () async {
    final l = await AppLocalizations.delegate.load(const Locale('tr'));
    final codes = RegExp(r'ErrorCode:\s*\n\s*type: string\s*\n\s*enum: \[([^\]]*)\]').firstMatch(File('../../server/openapi.yaml').readAsStringSync())!.group(1)!;
    for (final c in codes.split(',').map((c) => c.trim()).where((c) => c.isNotEmpty)) {
      expect(refusalText(l, c), isNot(l.errGeneric), reason: c);
    }
  });
}
