import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../model/sync.dart';
import '../net/api.dart';
import 'providers.dart';

/// What the screens show: the last good server state, plus calm status flags.
class GameView {
  const GameView({this.state, this.offline = false, this.loading = false, this.lastRefusal});
  final SyncState? state;
  final bool offline;
  final bool loading;

  /// The last business refusal code (e.g. DRAW_ALREADY_CLAIMED) for a calm message.
  final String? lastRefusal;

  GameView copy({SyncState? state, bool? offline, bool? loading, String? lastRefusal, bool clearRefusal = false}) => GameView(
        state: state ?? this.state,
        offline: offline ?? this.offline,
        loading: loading ?? this.loading,
        lastRefusal: clearRefusal ? null : (lastRefusal ?? this.lastRefusal),
      );
}

/// One place that talks to the server. Never retries on its own: a failed
/// refresh shows the offline banner and waits for the next resume or tap.
class GameController extends Notifier<GameView> {
  static const minResync = Duration(seconds: 30);
  DateTime? _lastSync;

  @override
  GameView build() => const GameView(loading: true);

  /// Sends queued intents, then syncs. Throttled to once per 30 s unless [force].
  Future<void> refresh({bool force = false}) async {
    final now = ref.read(clockProvider)();
    if (!force && _lastSync != null && now.difference(_lastSync!) < minResync) return;
    _lastSync = now;
    try {
      final outcomes = await ref.read(queueProvider).flush();
      final refusal = outcomes.whereType<ActRefused>().map((r) => r.code).lastOrNull;
      final s = await ref.read(apiProvider).sync();
      state = state.copy(state: s, offline: false, loading: false, lastRefusal: refusal);
    } on ApiUnavailable {
      state = state.copy(offline: true, loading: false);
    } catch (e) {
      // Anything unexpected still ends in the calm offline state, never a stuck spinner.
      state = state.copy(offline: true, loading: false);
    }
  }

  /// Whether an intent matching [test] is still waiting in the queue.
  bool queued(bool Function(Map<String, dynamic> body) test) => ref.read(queueProvider).pending.any((i) => test(i.body));

  /// Queues one intent (with its idempotency key) and tries to deliver it now.
  Future<void> act(Map<String, dynamic> body) async {
    await ref.read(queueProvider).enqueue(body);
    state = state.copy(clearRefusal: true);
    await refresh(force: true);
  }
}

final gameProvider = NotifierProvider<GameController, GameView>(GameController.new, retry: (_, __) => null);
