import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../model/mod.dart';
import '../model/sky.dart';
import '../model/sync.dart';
import 'auth.dart';

/// The server could not be reached or answered with a transient error.
class ApiUnavailable implements Exception {
  const ApiUnavailable(this.reason);
  final String reason;
  @override
  String toString() => 'ApiUnavailable($reason)';
}

/// One player intent with its idempotency key (created once, reused on every retry).
class Intent {
  const Intent(this.key, this.body);
  final String key;
  final Map<String, dynamic> body;
  Map<String, dynamic> toJson() => {'key': key, 'body': body};
  factory Intent.fromJson(Map<String, dynamic> j) => Intent(j['key'] as String, (j['body'] as Map).cast<String, dynamic>());
}

sealed class ActOutcome {
  const ActOutcome();
}

class ActOk extends ActOutcome {
  const ActOk(this.body);
  final Map<String, dynamic> body;
}

/// A business rule said no (stored by the server: retrying returns the same answer).
class ActRefused extends ActOutcome {
  const ActRefused(this.code, this.status);
  final String code;
  final int status;
}

/// The server asks to send the same intent again (409 RETRY).
class ActRetry extends ActOutcome {
  const ActRetry();
}

class Api {
  Api(this.base, this.tokens, this.client, {this.timeout = const Duration(seconds: 15)});
  final Uri base;
  final TokenSource tokens;
  final http.Client client;
  final Duration timeout;

  Future<SyncState> sync() async {
    final r = await _send('POST', '/v1/sync');
    if (r.statusCode != 200) throw ApiUnavailable('sync ${r.statusCode}');
    try {
      return SyncState.fromJson(jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>);
    } catch (e) {
      // e.g. a Wi-Fi login page (HTML) or a response this app version doesn't understand.
      throw ApiUnavailable('bad sync response: $e');
    }
  }

  /// The camp cities' current sky for the globe. Never throws: any failure
  /// (offline, auth, 5xx, a bad body) gives null and the globe shows no echoes.
  Future<SkyNow?> sky() async {
    try {
      final r = await _send('GET', '/v1/sky');
      if (r.statusCode != 200) return null;
      return SkyNow.fromJson(jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>);
    } catch (e) {
      return null;
    }
  }

  Future<ActOutcome> act(Intent i) async {
    final r = await _send('POST', '/v1/act', body: jsonEncode(i.body), key: i.key);
    final Map<String, dynamic> body;
    try {
      final text = utf8.decode(r.bodyBytes);
      body = text.isEmpty ? const <String, dynamic>{} : jsonDecode(text) as Map<String, dynamic>;
    } catch (e) {
      // Not our server talking (captive portal, proxy): keep the intent and retry later with the same key.
      throw ApiUnavailable('bad act response: $e');
    }
    if (r.statusCode == 200) return ActOk(body);
    final code = body['error'] as String? ?? 'UNKNOWN';
    if (r.statusCode == 409 && code == 'RETRY') return const ActRetry();
    if (r.statusCode == 400 || r.statusCode == 404 || r.statusCode == 409 || r.statusCode == 413) return ActRefused(code, r.statusCode);
    throw ApiUnavailable('act ${r.statusCode}');
  }

  /// The founder's moderation queue. A non-moderator gets [ActRefused] FORBIDDEN.
  Future<ModQueue> modQueue() async {
    final r = await _send('POST', '/v1/mod/queue');
    if (r.statusCode == 403) throw const ActRefused('FORBIDDEN', 403);
    if (r.statusCode != 200) throw ApiUnavailable('mod queue ${r.statusCode}');
    try {
      return ModQueue.fromJson(jsonDecode(utf8.decode(r.bodyBytes)) as Map<String, dynamic>);
    } catch (e) {
      throw ApiUnavailable('bad mod queue: $e');
    }
  }

  /// One reasoned decision: {nameId, decision: approve|reject, reason} or {speciesId, decision: dismiss, reason}.
  Future<ActOutcome> modDecide(Map<String, dynamic> decision) async {
    final r = await _send('POST', '/v1/mod/decide', body: jsonEncode(decision));
    Map<String, dynamic> body = const {};
    try {
      final text = utf8.decode(r.bodyBytes);
      if (text.isNotEmpty) body = jsonDecode(text) as Map<String, dynamic>;
    } catch (e) {
      throw ApiUnavailable('bad mod decide response: $e');
    }
    if (r.statusCode == 200) return ActOk(body);
    if (const {400, 403, 404, 409, 413}.contains(r.statusCode)) return ActRefused(body['error'] as String? ?? 'UNKNOWN', r.statusCode);
    throw ApiUnavailable('mod decide ${r.statusCode}');
  }

  Future<void> deleteAccount() async {
    final r = await _send('DELETE', '/v1/account');
    if (r.statusCode != 204) throw ApiUnavailable('delete ${r.statusCode}');
  }

  /// Sends with both tokens; on 401 refreshes them once and retries.
  /// Transport errors, 5xx and 429 become [ApiUnavailable].
  Future<http.Response> _send(String method, String path, {String? body, String? key}) async {
    for (var attempt = 0; attempt < 2; attempt++) {
      final refresh = attempt == 1;
      final req = http.Request(method, base.resolve(path))
        ..headers['Authorization'] = 'Bearer ${await tokens.idToken(refresh: refresh)}'
        ..headers['X-Firebase-AppCheck'] = await tokens.appCheckToken(refresh: refresh);
      if (key != null) req.headers['Idempotency-Key'] = key;
      if (body != null) {
        req.headers['content-type'] = 'application/json';
        req.body = body;
      }
      final http.Response r;
      try {
        r = await http.Response.fromStream(await client.send(req).timeout(timeout)).timeout(timeout);
      } on SocketException catch (e) {
        throw ApiUnavailable('socket: ${e.message}');
      } on http.ClientException catch (e) {
        throw ApiUnavailable('client: ${e.message}');
      } on TimeoutException {
        throw const ApiUnavailable('timeout');
      }
      if (r.statusCode == 401 && attempt == 0) continue;
      if (r.statusCode == 401 || r.statusCode == 429 || r.statusCode >= 500) throw ApiUnavailable('$method $path ${r.statusCode}');
      return r;
    }
    throw const ApiUnavailable('unreachable');
  }
}
