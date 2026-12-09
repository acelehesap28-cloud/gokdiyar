import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:gokdiyar/app/game_controller.dart';
import 'package:gokdiyar/app/providers.dart';
import 'package:gokdiyar/l10n/app_localizations.dart';
import 'package:gokdiyar/net/api.dart';
import 'package:gokdiyar/net/auth.dart';
import 'package:gokdiyar/net/queue.dart';
import 'package:gokdiyar/screens/map_screen.dart';
import 'package:gokdiyar/species/catalog.dart';
import 'package:gokdiyar/species/living_plate.dart';
import 'package:gokdiyar/world/globe_view.dart';
import 'package:gokdiyar/world/map_data.dart';
import 'package:gokdiyar/world/world_flags.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'species.dart';

class _Tokens implements TokenSource {
  @override
  Future<String> idToken({bool refresh = false}) async => 'id';
  @override
  Future<String> appCheckToken({bool refresh = false}) async => 'ac';
}

/// The real map content, as copied by tool/copy_content.py.
MapData loadTestMap() => MapData.fromJson(jsonDecode(File('assets/map/mistcoast.json').readAsStringSync()) as Map<String, dynamic>);

/// How many times a world shader was asked for in the last [worldHost].
int mapShaderLoads = 0, globeShaderLoads = 0;

/// Every request path the last [worldHost] served.
final served = <String>[];

/// [child] inside the app's providers after the first sync (fixture
/// sync_established.json, changed by [edit]). `/v1/sky` answers [sky]
/// (null: HTTP 500). [worldApproved] overrides kWorldArtApproved.
Future<Widget> worldHost(
  Widget Function() child, {
  void Function(Map<String, dynamic> sync)? edit,
  Map<String, dynamic>? sky,
  bool disableAnimations = true,
  bool? worldApproved,
  Locale locale = const Locale('tr'),
}) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  mapShaderLoads = 0;
  globeShaderLoads = 0;
  served.clear();
  final sync = jsonDecode(File('test/fixtures/sync_established.json').readAsStringSync()) as Map<String, dynamic>;
  edit?.call(sync);
  final client = MockClient((r) async {
    served.add(r.url.path);
    if (r.url.path == '/v1/sky') {
      if (sky == null) return http.Response('{"error":"down"}', 500);
      return http.Response(jsonEncode(sky), 200, headers: {'content-type': 'application/json; charset=utf-8'});
    }
    if (r.url.path == '/v1/act') return http.Response(jsonEncode({'ok': true}), 200);
    return http.Response(jsonEncode(sync), 200, headers: {'content-type': 'application/json; charset=utf-8'});
  });
  final api = Api(Uri.parse('https://api.test'), _Tokens(), client);
  final map = loadTestMap();
  return ProviderScope(
    overrides: [
      apiProvider.overrideWithValue(api),
      queueProvider.overrideWithValue(IntentQueue(prefs, api)),
      prefsProvider.overrideWithValue(prefs),
      speciesCatalogProvider.overrideWith((ref) async => SpeciesCatalog.fromJson(testCatalog)),
      plateProgramProvider.overrideWithValue(() async => throw Exception('no GPU in tests')),
      mapDataProvider.overrideWith((ref) async => map),
      mapProgramProvider.overrideWithValue(() async {
        mapShaderLoads++;
        throw Exception('no GPU in tests');
      }),
      globeProgramProvider.overrideWithValue(() async {
        globeShaderLoads++;
        throw Exception('no GPU in tests');
      }),
      clockProvider.overrideWithValue(() => DateTime.utc(2026, 12, 9, 18)),
      if (worldApproved != null) worldArtApprovedProvider.overrideWithValue(worldApproved),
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
