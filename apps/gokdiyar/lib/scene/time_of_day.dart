/// Painted variants of a scene, by time of day.
enum SceneTime { night, dawn, day, dusk }

/// Which two variants to cross-fade for a local hour, and how far.
class TimeBlend {
  const TimeBlend(this.a, this.b, this.mix);
  final SceneTime a;
  final SceneTime b;
  final double mix; // 0 → a, 1 → b

  /// Effect weights (night, dawn, day, dusk), summing to 1.
  List<double> get weights {
    final w = [0.0, 0.0, 0.0, 0.0];
    w[a.index] += 1 - mix;
    w[b.index] += mix;
    return w;
  }

  @override
  String toString() => 'TimeBlend($a → $b, ${mix.toStringAsFixed(2)})';
}

double _smooth(double e0, double e1, double x) {
  final t = ((x - e0) / (e1 - e0)).clamp(0.0, 1.0);
  return t * t * (3 - 2 * t);
}

/// night → dawn (05:00–06:45) → day (06:45–09:30) → dusk (15:00–17:00) → night (17:36–19:24).
/// Mirrors prototypes/style-v4 index.html `timeKeys` (art bible §3).
TimeBlend blendForHour(double hour) {
  final h = hour % 24;
  const segs = [
    (5.0, 6.75, SceneTime.night, SceneTime.dawn),
    (6.75, 9.5, SceneTime.dawn, SceneTime.day),
    (15.0, 17.0, SceneTime.day, SceneTime.dusk),
    (17.6, 19.4, SceneTime.dusk, SceneTime.night),
  ];
  if (h < 5.0 || h >= 19.4) return const TimeBlend(SceneTime.night, SceneTime.night, 0);
  if (h >= 9.5 && h < 15.0) return const TimeBlend(SceneTime.day, SceneTime.day, 0);
  if (h >= 17.0 && h < 17.6) return const TimeBlend(SceneTime.dusk, SceneTime.dusk, 0);
  for (final s in segs) {
    if (h >= s.$1 && h < s.$2) return TimeBlend(s.$3, s.$4, _smooth(s.$1, s.$2, h));
  }
  return const TimeBlend(SceneTime.night, SceneTime.night, 0);
}
