import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/scene/sun.dart';

double deg(double r) => r * 180 / math.pi;

void main() {
  test('December solstice noon UTC: declination ≈ −23.44°, sun over longitude ≈ 0°', () {
    final t = DateTime.utc(2026, 12, 21, 12);
    expect(sunDeclinationDeg(t), closeTo(-23.44, 0.5));
    expect(subsolarLongitudeDeg(t), closeTo(0, 1.0));
    final v = sunDirection(t);
    expect(v.length, closeTo(1, 1e-6)); // Vector3 is float32
    expect(deg(math.asin(v.y)), closeTo(-23.44, 0.5));
    expect(deg(math.atan2(v.x, v.z)), closeTo(0, 1.0));
  });

  test('June solstice: declination ≈ +23.44°', () {
    expect(sunDeclinationDeg(DateTime.utc(2026, 6, 21, 12)), closeTo(23.44, 0.5));
  });

  test('sun moves west 15° per hour', () {
    final a = subsolarLongitudeDeg(DateTime.utc(2026, 3, 1, 12));
    final b = subsolarLongitudeDeg(DateTime.utc(2026, 3, 1, 13));
    expect(a - b, closeTo(15, 0.1));
  });
}
