/// Rendering quality tier chosen from measured frame times on first launch.
enum QualityTier { low, medium, high }

/// Median frame time ≤ [highMs] → high, ≤ [mediumMs] → medium, otherwise (or no data) low.
QualityTier pickTier(List<Duration> frameTimes, {double highMs = 12, double mediumMs = 20}) {
  if (frameTimes.isEmpty) return QualityTier.low;
  final sorted = [...frameTimes]..sort();
  final mid = sorted.length ~/ 2;
  final medianUs = sorted.length.isOdd
      ? sorted[mid].inMicroseconds
      : (sorted[mid - 1].inMicroseconds + sorted[mid].inMicroseconds) ~/ 2;
  if (medianUs <= highMs * 1000) return QualityTier.high;
  if (medianUs <= mediumMs * 1000) return QualityTier.medium;
  return QualityTier.low;
}

/// Measures frame times once the scene is running. The first [warmup] frames
/// (shader compilation, texture upload) are ignored; after [window] measured
/// frames [decide] returns a tier.
class TierProbe {
  TierProbe({this.warmup = 30, this.window = 120});
  final int warmup;
  final int window;
  int _seen = 0;
  final _samples = <Duration>[];

  bool get done => _samples.length >= window;

  void add(Duration frame) {
    if (done) return;
    if (_seen++ < warmup) return;
    _samples.add(frame);
  }

  /// Frames are measured at Medium's render scale (0.6); High draws at 0.8, i.e.
  /// (0.8/0.6)² ≈ 1.78× the pixels, so it must fit 12 ms after that growth.
  static const highMsAtMedium = 12 * (0.6 * 0.6) / (0.8 * 0.8); // 6.75 ms

  /// The tier once [window] frames were measured, else null.
  QualityTier? decide() => done ? pickTier(_samples, highMs: highMsAtMedium) : null;

  /// For a timeout: a tier from what was measured, if at least 30 frames.
  QualityTier? decideEarly() => _samples.length >= 30 ? pickTier(_samples, highMs: highMsAtMedium) : null;
}
