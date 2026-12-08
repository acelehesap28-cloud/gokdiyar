import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/app/providers.dart';
import 'package:gokdiyar/l10n/app_localizations.dart';
import 'package:gokdiyar/net/api.dart';
import 'package:gokdiyar/net/auth.dart';
import 'package:gokdiyar/net/queue.dart';
import 'package:gokdiyar/screens/onboarding.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeTokens implements TokenSource {
  @override
  Future<String> idToken({bool refresh = false}) async => 'id';
  @override
  Future<String> appCheckToken({bool refresh = false}) async => 'ac';
}

class Harness {
  final acts = <Map<String, dynamic>>[];
  String? city;
  int crashEnables = 0;
  late final http.Client client = MockClient((r) async {
    if (r.url.path == '/v1/act') {
      final b = jsonDecode(r.body) as Map<String, dynamic>;
      acts.add(b);
      if (b['type'] == 'set_city') city = b['city'] as String;
      return http.Response(jsonEncode({'player': {'city': city}, 'claimed': []}), 200);
    }
    final j = jsonDecode(File('test/fixtures/sync_new.json').readAsStringSync()) as Map<String, dynamic>;
    (j['player'] as Map<String, dynamic>)['city'] = city;
    return http.Response.bytes(utf8.encode(jsonEncode(j)), 200);
  });

  Future<Widget> app(SharedPreferences prefs, {Locale locale = const Locale('tr')}) async {
    final api = Api(Uri.parse('https://api.test'), FakeTokens(), client);
    return ProviderScope(
      overrides: [
        apiProvider.overrideWithValue(api),
        queueProvider.overrideWithValue(IntentQueue(prefs, api)),
        prefsProvider.overrideWithValue(prefs),
        crashReportsProvider.overrideWithValue(() async => crashEnables++),
      ],
      child: MaterialApp(
        locale: locale,
        localizationsDelegates: const [AppLocalizations.delegate, GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
        supportedLocales: AppLocalizations.supportedLocales,
        home: const OnboardingGate(child: Text('CAMP')),
      ),
    );
  }
}

Future<SharedPreferences> freshPrefs([Map<String, Object> v = const {}]) async {
  SharedPreferences.setMockInitialValues(v);
  return SharedPreferences.getInstance();
}

void main() {
  testWidgets('notice shown once per version; crash reports only after accepting', (t) async {
    final h = Harness();
    final prefs = await freshPrefs();
    await t.pumpWidget(await h.app(prefs));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('privacy-accept')), findsOneWidget);
    expect(h.crashEnables, 0);
    await t.tap(find.byKey(const Key('privacy-accept')));
    await t.pumpAndSettle();
    expect(h.crashEnables, 1);
    expect(prefs.getInt('privacy_notice_accepted'), privacyNoticeVersion);
    // A new start with the same storage does not show the notice again.
    await t.pumpWidget(await Harness().app(prefs));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('privacy-accept')), findsNothing);
  });

  testWidgets('city confirm sends set_city with the id only', (t) async {
    final h = Harness();
    final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion});
    await t.pumpWidget(await h.app(prefs));
    await t.pumpAndSettle();
    expect(find.text('İstanbul'), findsOneWidget); // Turkish letters render
    await t.tap(find.text('Ankara'));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('city-confirm-yes')));
    await t.pumpAndSettle();
    expect(h.acts, [
      {'type': 'set_city', 'city': 'ank'}
    ]);
    expect(find.text('CAMP'), findsOneWidget);
  });

  testWidgets('back from confirm sends nothing', (t) async {
    final h = Harness();
    final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion});
    await t.pumpWidget(await h.app(prefs));
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.text('Bergen'), 200); // the world group is below the fold
    await t.tap(find.text('Bergen'));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('city-confirm-no')));
    await t.pumpAndSettle();
    expect(h.acts, isEmpty);
    expect(find.text('CAMP'), findsNothing);
  });

  testWidgets('English notice and grouping', (t) async {
    final prefs = await freshPrefs();
    await t.pumpWidget(await Harness().app(prefs, locale: const Locale('en')));
    await t.pumpAndSettle();
    expect(find.textContaining('anonymous'), findsWidgets);
  });
}
