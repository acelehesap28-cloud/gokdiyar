import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/quality/tier.dart';
import 'package:gokdiyar/scene/time_of_day.dart';

List<Duration> ms(List<double> v) => [for (final x in v) Duration(microseconds: (x * 1000).round())];

void main() {
  group('pickTier', () {
    test('median ≤ 12 ms → high', () => expect(pickTier(ms([8, 12, 30])), QualityTier.high));
    test('median just above 12 ms → medium', () => expect(pickTier(ms([12.1, 12.1, 5])), QualityTier.medium));
    test('median ≤ 20 ms → medium', () => expect(pickTier(ms([20, 19, 40])), QualityTier.medium));
    test('median > 20 ms → low', () => expect(pickTier(ms([25, 22, 9])), QualityTier.low));
    test('even count uses the mean of the two middle values', () {
      expect(pickTier(ms([10, 13, 11, 30])), QualityTier.high); // (11+13)/2 = 12
      expect(pickTier(ms([10, 14, 11, 30])), QualityTier.medium); // (11+14)/2 = 12.5
    });
    test('no data → low (safe default)', () => expect(pickTier([]), QualityTier.low));
  });

  group('TierProbe', () {
    test('slow warm-up frames do not demote a fast phone', () {
      final p = TierProbe();
      for (var i = 0; i < 30; i++) {
        p.add(const Duration(milliseconds: 250)); // shader compile, texture upload
      }
      expect(p.decide(), isNull);
      for (var i = 0; i < 120; i++) {
        p.add(const Duration(milliseconds: 5));
      }
      expect(p.decide(), QualityTier.high);
    });
    test('undecided until the window is full', () {
      final p = TierProbe(warmup: 2, window: 3);
      for (var i = 0; i < 4; i++) {
        p.add(const Duration(milliseconds: 30));
      }
      expect(p.decide(), isNull);
      p.add(const Duration(milliseconds: 30));
      expect(p.decide(), QualityTier.low);
    });
    test('High must fit after the 0.6 → 0.8 render-scale step', () {
      // Measured at Medium (0.6 scale); High draws (0.8/0.6)² ≈ 1.78× the pixels.
      final ok = TierProbe(warmup: 0, window: 3);
      final tight = TierProbe(warmup: 0, window: 3);
      for (var i = 0; i < 3; i++) {
        ok.add(const Duration(microseconds: 6500));
        tight.add(const Duration(milliseconds: 10));
      }
      expect(ok.decide(), QualityTier.high);
      expect(tight.decide(), QualityTier.medium); // 10 ms × 1.78 ≈ 18 ms at High: would drop frames
    });

    test('decideEarly needs at least 30 measured frames', () {
      final p = TierProbe();
      for (var i = 0; i < 59; i++) {
        p.add(const Duration(milliseconds: 15));
      }
      expect(p.decideEarly(), isNull); // 29 measured
      p.add(const Duration(milliseconds: 15));
      expect(p.decideEarly(), QualityTier.medium);
    });
  });

  group('blendForHour', () {
    test('deep night', () => expect(blendForHour(2).weights, [1, 0, 0, 0]));
    test('midday', () => expect(blendForHour(12).weights, [0, 0, 1, 0]));
    test('dawn transition is a cross-fade', () {
      final b = blendForHour(5.875);
      expect(b.a, SceneTime.night);
      expect(b.b, SceneTime.dawn);
      expect(b.mix, closeTo(0.5, 1e-9));
    });
    test('weights always sum to 1', () {
      for (var h = 0.0; h < 24; h += 0.25) {
        expect(blendForHour(h).weights.reduce((a, b) => a + b), closeTo(1, 1e-9), reason: 'h=$h');
      }
    });
  });
}
