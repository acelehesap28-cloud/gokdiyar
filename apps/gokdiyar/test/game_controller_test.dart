import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/app/game_controller.dart';
import 'package:gokdiyar/app/providers.dart';
import 'package:gokdiyar/net/api.dart';
import 'package:gokdiyar/net/auth.dart';
import 'package:gokdiyar/net/queue.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeTokens implements TokenSource {
  @override
  Future<String> idToken({bool refresh = false}) async => 'id';
  @override
  Future<String> appCheckToken({bool refresh = false}) async => 'ac';
}

/// A tiny fake server: sync returns the established fixture with `balances` patched by acts.
class FakeServer {
  bool down = false;
  int syncs = 0;
  final balances = <String, int>{'fog_silver': 2000};
  late final client = MockClient((r) async {
    if (down) throw const SocketException('offline');
    if (r.url.path == '/v1/sync') {
      syncs++;
      final j = jsonDecode(File('test/fixtures/sync_established.json').readAsStringSync()) as Map<String, dynamic>;
      j['balances'] = balances;
      return http.Response.bytes(utf8.encode(jsonEncode(j)), 200);
    }
    if (r.url.path == '/v1/act') {
      balances['star_salt'] = (balances['star_salt'] ?? 0) + 1000;
      return http.Response(jsonEncode({'grants': [], 'day': '2026-12-07'}), 200);
    }
    return http.Response('{}', 404);
  });
}

Future<(ProviderContainer, FakeServer)> make({DateTime Function()? clock}) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  final server = FakeServer();
  final api = Api(Uri.parse('https://api.test'), FakeTokens(), server.client, timeout: const Duration(seconds: 1));
  final c = ProviderContainer(overrides: [
    apiProvider.overrideWithValue(api),
    queueProvider.overrideWithValue(IntentQueue(prefs, api)),
    if (clock != null) clockProvider.overrideWithValue(clock),
  ]);
  addTearDown(c.dispose);
  return (c, server);
}

void main() {
  test('refresh loads state', () async {
    final (c, _) = await make();
    await c.read(gameProvider.notifier).refresh(force: true);
    final v = c.read(gameProvider);
    expect(v.state!.player.city, 'ist');
    expect(v.offline, isFalse);
  });

  test('act then refresh shows new balances', () async {
    final (c, _) = await make();
    await c.read(gameProvider.notifier).act({'type': 'claim_draw'});
    expect(c.read(gameProvider).state!.balances['star_salt'], 1000);
  });

  test('offline act stays queued and shows the offline banner', () async {
    final (c, server) = await make();
    server.down = true;
    await c.read(gameProvider.notifier).act({'type': 'claim_draw'});
    expect(c.read(gameProvider).offline, isTrue);
    expect(c.read(queueProvider).pending, hasLength(1));
    server.down = false;
    await c.read(gameProvider.notifier).refresh(force: true);
    expect(c.read(queueProvider).pending, isEmpty);
    expect(c.read(gameProvider).offline, isFalse);
  });

  test('resume syncs at most once per 30 s', () async {
    var now = DateTime(2026, 12, 8, 10);
    final (c, server) = await make(clock: () => now);
    final g = c.read(gameProvider.notifier);
    await g.refresh();
    await g.refresh();
    expect(server.syncs, 1);
    now = now.add(const Duration(seconds: 31));
    await g.refresh();
    expect(server.syncs, 2);
  });

  test('no automatic retry loop when offline', () async {
    final (c, server) = await make();
    server.down = true;
    await c.read(gameProvider.notifier).refresh(force: true);
    await Future<void>.delayed(const Duration(milliseconds: 200));
    expect(server.syncs, 0);
    expect(c.read(gameProvider).offline, isTrue);
  });
}
