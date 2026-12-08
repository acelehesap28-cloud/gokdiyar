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
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeTokens implements TokenSource {
  @override
  Future<String> idToken({bool refresh = false}) async => 'id';
  @override
  Future<String> appCheckToken({bool refresh = false}) async => 'ac';
}

Future<(Widget, List<String>)> camp({Locale locale = const Locale('tr')}) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  final acts = <String>[];
  final client = MockClient((r) async {
    if (r.url.path == '/v1/act') {
      acts.add((jsonDecode(r.body) as Map)['type'] as String);
      await Future<void>.delayed(const Duration(milliseconds: 50)); // a slow network
      return http.Response(jsonEncode({'grants': [], 'from': 0, 'to': 0}), 200);
    }
    return http.Response.bytes(File('test/fixtures/sync_established.json').readAsBytesSync(), 200);
  });
  final api = Api(Uri.parse('https://api.test'), FakeTokens(), client);
  final w = ProviderScope(
    overrides: [
      apiProvider.overrideWithValue(api),
      queueProvider.overrideWithValue(IntentQueue(prefs, api)),
      prefsProvider.overrideWithValue(prefs),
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
}
