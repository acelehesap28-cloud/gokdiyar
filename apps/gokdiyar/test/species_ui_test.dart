import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/app/game_controller.dart';
import 'package:gokdiyar/app/providers.dart';
import 'package:gokdiyar/l10n/app_localizations.dart';
import 'package:gokdiyar/model/sync.dart';
import 'package:gokdiyar/net/api.dart';
import 'package:gokdiyar/net/auth.dart';
import 'package:gokdiyar/net/queue.dart';
import 'package:gokdiyar/screens/atlas_screen.dart';
import 'package:gokdiyar/screens/discovery_view.dart';
import 'package:gokdiyar/screens/header_buttons.dart';
import 'package:gokdiyar/screens/mod_screen.dart';
import 'package:gokdiyar/screens/name_sheet.dart';
import 'package:gokdiyar/screens/species_page.dart';
import 'package:gokdiyar/species/catalog.dart';
import 'package:gokdiyar/species/living_plate.dart';
import 'package:gokdiyar/species/naming.dart';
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

/// Every /v1/act body sent by the last [host].
final acts = <Map<String, dynamic>>[];

/// Every /v1/mod/decide body sent by the last [host].
final decisions = <Map<String, dynamic>>[];

Future<ui.FragmentProgram> _noShader() async => throw Exception('no GPU in tests');

const _queue = {
  'names': [
    {'nameId': 'n1', 'speciesId': 'breathing-fan-lichen', 'kind': 'free', 'text': 'Gece Feneri', 'status': 'pending', 'reports': 0, 'createdAt': 1},
  ],
  'plates': [
    {'speciesId': 'constellation-moth', 'reports': 2},
  ],
};

AtlasEntryJson entry(Map<String, dynamic> sync, String id) => (sync['atlas'] as List).cast<Map<String, dynamic>>().firstWhere((a) => a['id'] == id);
typedef AtlasEntryJson = Map<String, dynamic>;

/// [child] inside the app's providers, after the first sync. [edit] changes the
/// fixture; [afterAct] changes it once an act arrives (what the server would do).
Future<Widget> host(
  Widget Function() child, {
  Locale locale = const Locale('tr'),
  void Function(Map<String, dynamic> sync)? edit,
  void Function(Map<String, dynamic> body, Map<String, dynamic> sync)? afterAct,
  bool disableAnimations = false,
  bool Function(String path)? down,
  Future<SpeciesCatalog> Function()? catalog,
}) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  acts.clear();
  decisions.clear();
  final sync = jsonDecode(File('test/fixtures/sync_established.json').readAsStringSync()) as Map<String, dynamic>;
  edit?.call(sync);
  final client = MockClient((r) async {
    if (down?.call(r.url.path) ?? false) {
      if (r.url.path == '/v1/act') acts.add(jsonDecode(r.body) as Map<String, dynamic>);
      throw http.ClientException('offline');
    }
    switch (r.url.path) {
      case '/v1/act':
        final body = jsonDecode(r.body) as Map<String, dynamic>;
        acts.add(body);
        afterAct?.call(body, sync);
        return http.Response(jsonEncode({'ok': true}), 200);
      case '/v1/mod/queue':
        return http.Response(jsonEncode(_queue), 200, headers: {'content-type': 'application/json; charset=utf-8'});
      case '/v1/mod/decide':
        decisions.add(jsonDecode(r.body) as Map<String, dynamic>);
        return http.Response(jsonEncode({'ok': true}), 200);
    }
    return http.Response(jsonEncode(sync), 200, headers: {'content-type': 'application/json; charset=utf-8'});
  });
  final api = Api(Uri.parse('https://api.test'), FakeTokens(), client);
  return ProviderScope(
    overrides: [
      apiProvider.overrideWithValue(api),
      queueProvider.overrideWithValue(IntentQueue(prefs, api)),
      prefsProvider.overrideWithValue(prefs),
      speciesCatalogProvider.overrideWith((ref) async => catalog != null ? catalog() : SpeciesCatalog.fromJson(testCatalog)),
      plateProgramProvider.overrideWithValue(_noShader),
    ],
    child: MaterialApp(
      locale: locale,
      localizationsDelegates: const [AppLocalizations.delegate, GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
      supportedLocales: AppLocalizations.supportedLocales,
      builder: (context, w) => MediaQuery(data: MediaQuery.of(context).copyWith(disableAnimations: disableAnimations), child: w!),
      home: Consumer(builder: (context, ref, _) {
        if (ref.watch(gameProvider).state == null) {
          scheduleMicrotask(() => ref.read(gameProvider.notifier).refresh(force: true));
          return const SizedBox();
        }
        return child();
      }),
    ),
  );
}

Finder keyPrefix(String p) => find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key as ValueKey<String>).value.startsWith(p));

const _todayFind = TodayFind('breathing-fan-lichen', true, true, '55d73f53-293c-4061-87e2-00fca2af0816');

void main() {
  group('names (client mirror of server/src/names)', () {
    test('fnv1a32 matches the server', () {
      expect(fnv1a32(''), 0x811c9dc5);
      expect(fnv1a32('a'), 0xe40c292c);
    });

    test('guided names match the server for the real catalog', () {
      final c = SpeciesCatalog.fromJson(jsonDecode(File('assets/species/catalog.json').readAsStringSync()) as Map<String, dynamic>);
      expect(guidedName(c, c.byId('fog-veil-drifter')!, 3), 'Aerocyma lenta');
      expect(guidedName(c, c.byId('breathing-fan-lichen')!, 0), 'Rorimantia respirans');
      for (final s in c.all) {
        for (var i = 0; i < 5; i++) {
          expect(checkFreeName(guidedName(c, s, i)!), FreeName.ok, reason: '${s.id} $i');
        }
      }
    });

    test('free text checks mirror validateFree', () {
      expect(checkFreeName('ab'), FreeName.invalid);
      expect(checkFreeName('a' * 29), FreeName.invalid);
      expect(checkFreeName('Sis3li'), FreeName.invalid);
      expect(checkFreeName('www.x.com'), FreeName.invalid);
      expect(checkFreeName('Gece  Feneri'), FreeName.ok);
      expect(tidyName('  Gece  Feneri '), 'Gece Feneri');
      expect(nameTitle('ışık böceği'), 'Işık Böceği');
      expect(nameTitle('istanbul sisi'), 'İstanbul Sisi');
    });
  });

  testWidgets('a failed shader falls back to the still image', (t) async {
    await t.pumpWidget(ProviderScope(
      overrides: [plateProgramProvider.overrideWithValue(_noShader)],
      child: const MaterialApp(
        home: LivingPlate(plateAsset: 'assets/species/none/plate.webp', maskAsset: 'assets/species/none/mask.webp', fallback: Text('paper')),
      ),
    ));
    await t.pump();
    await t.pumpAndSettle();
    expect(find.byKey(const Key('plate-image-fallback')), findsOneWidget);
    expect(find.text('paper'), findsOneWidget); // the file is missing too: the calm placeholder, never a crash
  });

  testWidgets('Atlas: 36 cards, the unfound ones blank paper with the finder count', (t) async {
    await t.pumpWidget(await host(() => const AtlasScreen()));
    await t.pumpAndSettle();
    expect(keyPrefix('atlas-found-'), findsNWidgets(2));
    expect(keyPrefix('atlas-blank-'), findsNWidgets(34));
    expect(find.textContaining('kâşif buldu'), findsWidgets);
    expect(find.text('Nebulia sisgezer'), findsOneWidget);
    expect(find.textContaining('%'), findsNothing); // no completion percentage
    await t.ensureVisible(find.byKey(const Key('atlas-found-constellation-moth')));
    await t.tap(find.byKey(const Key('atlas-found-constellation-moth')));
    await t.pumpAndSettle();
    expect(find.byType(SpeciesPage), findsOneWidget);
  });

  testWidgets('species page: a deleted first finder reads "eski bir kâşif"', (t) async {
    await t.pumpWidget(await host(
      () => const SpeciesPage(speciesId: 'constellation-moth'),
      edit: (j) => entry(j, 'constellation-moth')
        ..['credit'] = 'former'
        ..['handle'] = null,
    ));
    await t.pumpAndSettle();
    expect(find.textContaining('eski bir kâşif'), findsOneWidget);
    expect(find.text('Nebulia sisgezer'), findsOneWidget);
    expect(find.text('Kanatlarında benekler var.'), findsOneWidget);
  });

  testWidgets('species page: placeholder tag and a name button when the player may name it', (t) async {
    await t.pumpWidget(await host(() => const SpeciesPage(speciesId: 'breathing-fan-lichen')));
    await t.pumpAndSettle();
    expect(find.text('geçici ad'), findsOneWidget);
    expect(find.text('Senin keşfin'), findsOneWidget);
    expect(find.byKey(const Key('species-placeholder')), findsOneWidget); // no approved plate yet
    expect(find.byKey(const Key('report-name')), findsNothing); // only approved names are reported
    await t.ensureVisible(find.byKey(const Key('species-name-it')));
    await t.tap(find.byKey(const Key('species-name-it')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('name-sheet')), findsOneWidget);
  });

  testWidgets('reporting a name asks first, then posts {type: report, target: name, speciesId}', (t) async {
    await t.pumpWidget(await host(() => const SpeciesPage(speciesId: 'constellation-moth')));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('report-name')));
    await t.tap(find.byKey(const Key('report-name')));
    await t.pumpAndSettle();
    expect(acts, isEmpty);
    await t.tap(find.byKey(const Key('report-confirm')));
    await t.pumpAndSettle();
    expect(acts.single, {'type': 'report', 'target': 'name', 'speciesId': 'constellation-moth'});
  });

  testWidgets('guided naming: chip 3 previews the name and posts epithet 3', (t) async {
    await t.pumpWidget(await host(() => const Scaffold(body: NameSheet(speciesId: 'breathing-fan-lichen'))));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('epithet-3')));
    await t.pump();
    expect(find.text('Rorimantia humida'), findsOneWidget);
    expect(find.textContaining("Rorimantia humida'da"), findsOneWidget); // the 1C locative suffix
    await t.ensureVisible(find.byKey(const Key('name-submit')));
    await t.tap(find.byKey(const Key('name-submit')));
    await t.pumpAndSettle();
    expect(acts.single, {
      'type': 'name_species',
      'speciesId': 'breathing-fan-lichen',
      'guided': {'epithet': 3},
    });
  });

  testWidgets('free naming: short text or no terms keeps submit off; then pending copy', (t) async {
    await t.pumpWidget(await host(
      () => const Scaffold(body: NameSheet(speciesId: 'breathing-fan-lichen')),
      afterAct: (body, sync) => entry(sync, 'breathing-fan-lichen')
        ..['name'] = 'Gece Feneri'
        ..['nameState'] = 'pending_mine'
        ..['canName'] = false,
    ));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('tab-free')));
    await t.pumpAndSettle();
    FilledButton submit() => t.widget<FilledButton>(find.byKey(const Key('name-submit')));
    await t.enterText(find.byKey(const Key('name-free-field')), 'ab');
    await t.pump();
    expect(submit().onPressed, isNull);
    await t.enterText(find.byKey(const Key('name-free-field')), 'Gece Feneri');
    await t.pump();
    expect(submit().onPressed, isNull); // terms not accepted yet
    await t.ensureVisible(find.byKey(const Key('name-terms')));
    await t.tap(find.byKey(const Key('name-terms')));
    await t.pump();
    expect(submit().onPressed, isNotNull);
    await t.ensureVisible(find.byKey(const Key('name-submit')));
    await t.tap(find.byKey(const Key('name-submit')));
    await t.pumpAndSettle();
    expect(acts.single, {
      'type': 'name_species',
      'speciesId': 'breathing-fan-lichen',
      'free': {'text': 'Gece Feneri', 'acceptTerms': true},
    });
    expect(find.text('Adın inceleniyor; o zamana dek herkes geçici adı görür.'), findsOneWidget);
  });

  testWidgets('discovery view: first finder is invited to name it, calmly', (t) async {
    await t.pumpWidget(await host(() => const DiscoveryView(find: _todayFind, reveal: true)));
    await t.pumpAndSettle();
    expect(find.text('Onu ilk sen buldun. Bir ad vermek ister misin?'), findsOneWidget);
    expect(find.text('Sis gelince yelpazeleri açılıyor.'), findsOneWidget);
    expect(find.text('sık'), findsOneWidget); // rarity is one quiet word
    expect(find.textContaining('!'), findsNothing); // no "rare!" banners
    expect(find.byKey(const Key('sell-55d73f53-293c-4061-87e2-00fca2af0816-academy')), findsOneWidget);
    await t.ensureVisible(find.byKey(const Key('discovery-name')));
    await t.tap(find.byKey(const Key('discovery-name')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('name-sheet')), findsOneWidget);
  });

  testWidgets('discovery view: not first → the credit line, no invitation (EN)', (t) async {
    await t.pumpWidget(await host(
      () => const DiscoveryView(find: TodayFind('constellation-moth', true, false, 'none'), reveal: true),
      locale: const Locale('en'),
    ));
    await t.pumpAndSettle();
    expect(find.text('First found by Kâşif 3F9A'), findsOneWidget);
    expect(find.byKey(const Key('discovery-name')), findsNothing);
  });

  testWidgets('animations off: the moment is still from the first frame', (t) async {
    await t.pumpWidget(await host(() => const DiscoveryView(find: _todayFind, reveal: true), disableAnimations: true));
    for (var i = 0; i < 6; i++) {
      await t.pump();
    }
    expect(t.widget<FadeTransition>(find.byKey(const Key('discovery-text'))).opacity.value, 1.0);
    expect(t.binding.hasScheduledFrame, isFalse);
  });

  testWidgets('animations on: the text arrives after the plate', (t) async {
    await t.pumpWidget(await host(() => const DiscoveryView(find: _todayFind, reveal: true)));
    for (var i = 0; i < 6; i++) {
      await t.pump();
    }
    expect(t.widget<FadeTransition>(find.byKey(const Key('discovery-text'))).opacity.value, lessThan(1.0));
    await t.pumpAndSettle();
  });

  testWidgets('the moderation screen is not reachable for a player', (t) async {
    await t.pumpWidget(await host(() => const Scaffold(body: HeaderButtons())));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('open-atlas')), findsOneWidget);
    expect(find.byKey(const Key('open-mod')), findsNothing);
  });

  testWidgets('moderator: queue lists names and plates; approve posts a reasoned decision', (t) async {
    await t.pumpWidget(await host(() => const Scaffold(body: HeaderButtons()), edit: (j) => j['moderator'] = true));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('open-mod')));
    await t.pumpAndSettle();
    expect(find.byType(ModScreen), findsOneWidget);
    expect(find.text('Gece Feneri'), findsOneWidget);
    await t.tap(find.byKey(const Key('mod-approve-n1')));
    await t.pumpAndSettle();
    expect(decisions.first, {'nameId': 'n1', 'decision': 'approve', 'reason': 'ok'});
    await t.ensureVisible(find.byKey(const Key('mod-dismiss-constellation-moth')));
    await t.tap(find.byKey(const Key('mod-dismiss-constellation-moth')));
    await t.pumpAndSettle();
    expect(decisions.last, {'speciesId': 'constellation-moth', 'decision': 'dismiss', 'reason': 'ok'});
  });

  testWidgets('moderator: approve always sends reason ok, whatever the dropdown says', (t) async {
    await t.pumpWidget(await host(() => const ModScreen(), edit: (j) => j['moderator'] = true));
    await t.pumpAndSettle();
    t.widget<DropdownButton<String>>(find.byKey(const Key('mod-reason-n1'))).onChanged!('profanity');
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('mod-approve-n1')));
    await t.pumpAndSettle();
    expect(decisions.single, {'nameId': 'n1', 'decision': 'approve', 'reason': 'ok'});
  });

  testWidgets('species page: no "report name" on a name you gave yourself', (t) async {
    await t.pumpWidget(await host(
      () => const SpeciesPage(speciesId: 'breathing-fan-lichen'),
      edit: (j) => entry(j, 'breathing-fan-lichen')
        ..['nameState'] = 'approved'
        ..['canName'] = false,
    ));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('report-name')), findsNothing);
  });

  testWidgets('species page: a report sent offline says it will go once connected', (t) async {
    await t.pumpWidget(await host(() => const SpeciesPage(speciesId: 'constellation-moth'), down: (p) => p == '/v1/act'));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('report-name')));
    await t.tap(find.byKey(const Key('report-name')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('report-confirm')));
    await t.pumpAndSettle();
    expect(find.text('Bağlantı gelince gönderilecek.'), findsOneWidget);
    expect(find.text('Teşekkürler, bildirimin alındı.'), findsNothing);
  });

  testWidgets('species page: offline report reads natively in English too', (t) async {
    await t.pumpWidget(await host(() => const SpeciesPage(speciesId: 'constellation-moth'), locale: const Locale('en'), down: (p) => p == '/v1/act'));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('report-name')));
    await t.tap(find.byKey(const Key('report-name')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('report-confirm')));
    await t.pumpAndSettle();
    expect(find.text("It will be sent once we're connected."), findsOneWidget);
  });

  testWidgets('naming: when only the sync after the name fails, the wording stays neutral', (t) async {
    await t.pumpWidget(await host(() => const Scaffold(body: NameSheet(speciesId: 'breathing-fan-lichen')), down: (p) => p != '/v1/act' && acts.isNotEmpty));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('name-submit')));
    await t.tap(find.byKey(const Key('name-submit')));
    await t.pumpAndSettle();
    expect(acts, hasLength(1));
    expect(find.text('Adın kaydedildi; bağlantı gelince iletilecek.'), findsOneWidget);
  });

  testWidgets('naming: a missing catalog says so calmly and asks for it again', (t) async {
    var loads = 0;
    await t.pumpWidget(await host(
      () => const Scaffold(body: NameSheet(speciesId: 'breathing-fan-lichen')),
      catalog: () async {
        loads++;
        throw Exception('no catalog');
      },
    ));
    await t.pumpAndSettle();
    expect(find.text('Ad seçenekleri şu an yüklenemedi; biraz sonra yeniden dene.'), findsOneWidget);
    expect(loads, greaterThanOrEqualTo(2));
  });

  testWidgets('naming: a missing catalog reads natively in English', (t) async {
    await t.pumpWidget(await host(
      () => const Scaffold(body: NameSheet(speciesId: 'breathing-fan-lichen')),
      locale: const Locale('en'),
      catalog: () async => throw Exception('no catalog'),
    ));
    await t.pumpAndSettle();
    expect(find.text("Name choices can't be loaded right now; try again in a little while."), findsOneWidget);
  });

  testWidgets('Atlas: an empty atlas says it fills in once connected', (t) async {
    await t.pumpWidget(await host(() => const AtlasScreen(), edit: (j) => j['atlas'] = <dynamic>[]));
    await t.pumpAndSettle();
    expect(find.text('Atlas bağlantı gelince dolacak.'), findsOneWidget);
  });

  testWidgets('Atlas: the empty atlas line reads natively in English', (t) async {
    await t.pumpWidget(await host(() => const AtlasScreen(), locale: const Locale('en'), edit: (j) => j['atlas'] = <dynamic>[]));
    await t.pumpAndSettle();
    expect(find.text("The Atlas will fill in once we're connected."), findsOneWidget);
  });

  test('no Turkish string puts "!" next to "nadir"; every key exists in both languages', () {
    final tr = jsonDecode(File('lib/l10n/app_tr.arb').readAsStringSync()) as Map<String, dynamic>;
    final en = jsonDecode(File('lib/l10n/app_en.arb').readAsStringSync()) as Map<String, dynamic>;
    for (final e in tr.entries.where((e) => e.value is String)) {
      expect(RegExp(r'nadir\s*!|!\s*nadir', caseSensitive: false).hasMatch(e.value as String), isFalse, reason: e.key);
    }
    final keys = (Map<String, dynamic> m) => m.keys.where((k) => !k.startsWith('@')).toSet();
    expect(keys(tr), keys(en));
  });
}
