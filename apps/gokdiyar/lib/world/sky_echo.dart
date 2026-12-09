import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/providers.dart';
import '../model/sky.dart';

/// One camp city's live sky, shown on the globe (the Mirror).
class SkyEcho {
  const SkyEcho(this.lat, this.lon, this.type, {this.mine = false});
  final double lat, lon;

  /// The server's weather type, or null.
  final String? type;

  /// The player's own camp city: it carries a thread to Mistcoast.
  final bool mine;
}

/// The globe shows at most this many echoes (shader uniform slots).
const maxEchoes = 16;

/// Echoes for [sky]: the player's city first (always included), then the
/// others in server order, at most [maxEchoes]. No sky → none.
List<SkyEcho> pickEchoes(SkyNow? sky, String? myCity) {
  if (sky == null) return const [];
  final out = <SkyEcho>[];
  for (final c in sky.cities) {
    if (c.id == myCity) out.add(SkyEcho(c.lat, c.lon, c.type, mine: true));
  }
  for (final c in sky.cities) {
    if (out.length >= maxEchoes) break;
    if (c.id != myCity) out.add(SkyEcho(c.lat, c.lon, c.type));
  }
  return out.length > maxEchoes ? out.sublist(0, maxEchoes) : out;
}

/// The shader's code for an echo's look: 1 fog veil, 2 rain swirl,
/// 3 clear-night twinkle, 0 nothing drawn.
double echoCode(String? type) => switch (type) {
      'fog' => 1,
      'rain' => 2,
      'clear_night' => 3,
      _ => 0,
    };

/// The current sky, fetched once per globe visit. Never fails: null when the
/// server cannot be asked (the globe then has no echoes and no dialog).
final skyProvider = FutureProvider.autoDispose<SkyNow?>((ref) async {
  try {
    return await ref.read(apiProvider).sky();
  } catch (_) {
    return null;
  }
}, retry: (_, __) => null);
