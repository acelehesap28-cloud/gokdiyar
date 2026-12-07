import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import 'api.dart';

/// Player intents waiting to reach the server, in order, persisted across restarts.
/// Each intent keeps the idempotency key it was given when queued, so a retry
/// after a lost answer can never grant twice.
class IntentQueue {
  IntentQueue(this._prefs, this._api);
  static const _storeKey = 'intent_queue_v1';
  final SharedPreferences _prefs;
  final Api _api;

  List<Intent> get pending => [
        for (final e in (jsonDecode(_prefs.getString(_storeKey) ?? '[]') as List)) Intent.fromJson((e as Map).cast<String, dynamic>()),
      ];

  Future<void> _save(List<Intent> l) => _prefs.setString(_storeKey, jsonEncode([for (final i in l) i.toJson()]));

  Future<Intent> enqueue(Map<String, dynamic> body) async {
    final i = Intent(const Uuid().v4(), body);
    await _save([...pending, i]);
    return i;
  }

  /// Sends queued intents in order. Stops at the first one that cannot be
  /// delivered now (offline or RETRY) and keeps it and the rest for later.
  Future<List<ActOutcome>> flush() async {
    final done = <ActOutcome>[];
    var list = pending;
    while (list.isNotEmpty) {
      final ActOutcome out;
      try {
        out = await _api.act(list.first);
      } on ApiUnavailable {
        break;
      }
      if (out is ActRetry) break;
      done.add(out);
      list = list.sublist(1);
      await _save(list);
    }
    return done;
  }
}
