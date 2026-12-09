import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/net/api.dart';
import 'package:gokdiyar/net/auth.dart';
import 'package:gokdiyar/net/queue.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeTokens implements TokenSource {
  int idRefreshes = 0, acRefreshes = 0;
  @override
  Future<String> idToken({bool refresh = false}) async {
    if (refresh) idRefreshes++;
    return 'id-$idRefreshes';
  }

  @override
  Future<String> appCheckToken({bool refresh = false}) async {
    if (refresh) acRefreshes++;
    return 'ac-$acRefreshes';
  }
}

final base = Uri.parse('https://api.test');
String syncBody() => File('test/fixtures/sync_new.json').readAsStringSync();
http.Response json(Object body, [int status = 200]) => http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('sends both token headers and Idempotency-Key', () async {
    final seen = <http.BaseRequest>[];
    final api = Api(base, FakeTokens(), MockClient((r) async {
      seen.add(r);
      return json({'grants': [], 'from': 0, 'to': 0});
    }));
    final out = await api.act(Intent('11111111-1111-4111-8111-111111111111', {'type': 'claim_jars'}));
    expect(out, isA<ActOk>());
    expect(seen.single.headers['Authorization'], 'Bearer id-0');
    expect(seen.single.headers['X-Firebase-AppCheck'], 'ac-0');
    expect(seen.single.headers['Idempotency-Key'], '11111111-1111-4111-8111-111111111111');
  });

  test('401 refreshes once', () async {
    final tokens = FakeTokens();
    var calls = 0;
    final api = Api(base, tokens, MockClient((r) async {
      calls++;
      return json({'error': 'unauthorized'}, 401);
    }));
    await expectLater(api.sync(), throwsA(isA<ApiUnavailable>()));
    expect(calls, 2);
    expect(tokens.idRefreshes, 1);
    expect(tokens.acRefreshes, 1);
  });

  test('401 then success uses the refreshed tokens', () async {
    var calls = 0;
    final api = Api(base, FakeTokens(), MockClient((r) async {
      calls++;
      if (calls == 1) return json({'error': 'unauthorized'}, 401);
      expect(r.headers['Authorization'], 'Bearer id-1');
      return http.Response.bytes(utf8.encode(syncBody()), 200, headers: {'content-type': 'application/json'});
    }));
    expect((await api.sync()).player.city, isNull);
  });

  test('Turkish text decodes as UTF-8 even without a charset header', () async {
    final api = Api(base, FakeTokens(), MockClient((r) async => http.Response.bytes(utf8.encode(syncBody()), 200, headers: {'content-type': 'application/json'})));
    expect((await api.sync()).cities.first.name, 'İstanbul');
  });

  for (final entry in <String, Object>{
    'socket': const SocketException('down'),
    'client': http.ClientException('reset'),
    'timeout': TimeoutException('slow'),
  }.entries) {
    test('transport error (${entry.key}) → ApiUnavailable', () async {
      final api = Api(base, FakeTokens(), MockClient((r) async => throw entry.value));
      await expectLater(api.sync(), throwsA(isA<ApiUnavailable>()));
    });
  }

  test('an HTML page (captive portal) instead of JSON → ApiUnavailable, intent kept', () async {
    final html = MockClient((r) async => http.Response('<html>Wi-Fi login</html>', 200, headers: {'content-type': 'text/html'}));
    final api = Api(base, FakeTokens(), html);
    await expectLater(api.sync(), throwsA(isA<ApiUnavailable>()));
    await expectLater(api.act(Intent('k', {'type': 'claim_draw'})), throwsA(isA<ApiUnavailable>()));
    final q = IntentQueue(await SharedPreferences.getInstance(), api);
    await q.enqueue({'type': 'claim_draw'});
    await q.flush();
    expect(q.pending, hasLength(1));
  });

  test('5xx and 429 → ApiUnavailable', () async {
    for (final code in [500, 503, 429]) {
      final api = Api(base, FakeTokens(), MockClient((r) async => json({'error': 'x'}, code)));
      await expectLater(api.act(Intent('k', {'type': 'claim_draw'})), throwsA(isA<ApiUnavailable>()), reason: '$code');
    }
  });

  test('refused intent → ActRefused with code; RETRY → ActRetry', () async {
    final refused = Api(base, FakeTokens(), MockClient((r) async => json({'error': 'DRAW_ALREADY_CLAIMED'}, 409)));
    final o = await refused.act(Intent('k', {'type': 'claim_draw'}));
    expect(o, isA<ActRefused>().having((x) => x.code, 'code', 'DRAW_ALREADY_CLAIMED'));
    final retry = Api(base, FakeTokens(), MockClient((r) async => json({'error': 'RETRY'}, 409)));
    expect(await retry.act(Intent('k', {'type': 'claim_jars'})), isA<ActRetry>());
  });

  group('IntentQueue', () {
    test('retry reuses the key', () async {
      final keys = <String>[];
      var fail = true;
      final api = Api(base, FakeTokens(), MockClient((r) async {
        keys.add(r.headers['Idempotency-Key']!);
        if (fail) throw TimeoutException('slow');
        return json({'grants': [], 'from': 0, 'to': 0});
      }));
      final q = IntentQueue(await SharedPreferences.getInstance(), api);
      await q.enqueue({'type': 'claim_jars'});
      expect(await q.flush(), isEmpty); // kept
      fail = false;
      expect(await q.flush(), [isA<ActOk>()]);
      expect(keys, hasLength(2));
      expect(keys.toSet(), hasLength(1));
      expect(q.pending, isEmpty);
    });

    test('RETRY keeps the intent with the same key', () async {
      final keys = <String>[];
      var n = 0;
      final api = Api(base, FakeTokens(), MockClient((r) async {
        keys.add(r.headers['Idempotency-Key']!);
        return ++n == 1 ? json({'error': 'RETRY'}, 409) : json({'grants': [], 'from': 0, 'to': 0});
      }));
      final q = IntentQueue(await SharedPreferences.getInstance(), api);
      await q.enqueue({'type': 'claim_jars'});
      await q.flush();
      expect(q.pending, hasLength(1));
      await q.flush();
      expect(q.pending, isEmpty);
      expect(keys.toSet(), hasLength(1));
    });

    test('queue survives restart and flushes in order', () async {
      final prefs = await SharedPreferences.getInstance();
      final down = Api(base, FakeTokens(), MockClient((r) async => throw const SocketException('down')));
      final q1 = IntentQueue(prefs, down);
      await q1.enqueue({'type': 'claim_draw'});
      await q1.enqueue({'type': 'claim_jars'});
      await q1.flush();
      final order = <String>[];
      final up = Api(base, FakeTokens(), MockClient((r) async {
        order.add((jsonDecode(r.body) as Map)['type'] as String);
        return json({'ok': true});
      }));
      final q2 = IntentQueue(prefs, up); // a new app start on the same storage
      await q2.flush();
      expect(order, ['claim_draw', 'claim_jars']);
      expect(q2.pending, isEmpty);
    });

    test('refused intent leaves the queue', () async {
      final api = Api(base, FakeTokens(), MockClient((r) async => json({'error': 'CRAFT_QUEUE_FULL'}, 409)));
      final q = IntentQueue(await SharedPreferences.getInstance(), api);
      await q.enqueue({'type': 'craft_start', 'recipe': 'fog_flask'});
      final out = await q.flush();
      expect(out.single, isA<ActRefused>());
      expect(q.pending, isEmpty);
    });
  });

  group('sky (globe echoes) never throws', () {
    test('a good answer is parsed', () async {
      final api = Api(base, FakeTokens(), MockClient((r) async {
        expect(r.method, 'GET');
        expect(r.url.path, '/v1/sky');
        return json({
          'at': 5,
          'cities': [
            {'id': 'ist', 'lat': 41.01, 'lon': 28.98, 'type': 'fog'},
            {'id': 'sgp', 'lat': 1.35, 'lon': 103.82, 'type': null},
          ],
        });
      }));
      final sky = await api.sky();
      expect(sky!.at, 5);
      expect(sky.cities.length, 2);
      expect(sky.cities.first.type, 'fog');
      expect(sky.cities.last.type, isNull);
    });

    test('5xx, 401, offline, timeout-like errors and a bad body all give null', () async {
      for (final client in [
        MockClient((r) async => json({'error': 'x'}, 503)),
        MockClient((r) async => json({'error': 'unauthorized'}, 401)),
        MockClient((r) async => throw http.ClientException('offline')),
        MockClient((r) async => http.Response('not json', 200)),
        MockClient((r) async => json({'cities': 'nope'})),
      ]) {
        expect(await Api(base, FakeTokens(), client).sky(), isNull);
      }
    });
  });
}
