/// Rendering quality tier chosen from measured frame times on first launch.
enum QualityTier { low, medium, high }

/// Median frame time ≤ 12 ms → high, ≤ 20 ms → medium, otherwise (or no data) low.
QualityTier pickTier(List<Duration> frameTimes) {
  if (frameTimes.isEmpty) return QualityTier.low;
  final sorted = [...frameTimes]..sort();
  final mid = sorted.length ~/ 2;
  final medianUs = sorted.length.isOdd
      ? sorted[mid].inMicroseconds
      : (sorted[mid - 1].inMicroseconds + sorted[mid].inMicroseconds) ~/ 2;
  if (medianUs <= 12000) return QualityTier.high;
  if (medianUs <= 20000) return QualityTier.medium;
  return QualityTier.low;
}
