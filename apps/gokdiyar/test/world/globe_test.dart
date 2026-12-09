import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/model/sky.dart';
import 'package:gokdiyar/quality/tier.dart';
import 'package:gokdiyar/world/globe_view.dart';
import 'package:gokdiyar/world/sky_echo.dart';

SkyNow skyOf(int n, {String? type = 'fog'}) => SkyNow(1, [for (var i = 0; i < n; i++) SkyCity('c$i', -60 + i * 5.0, -170 + i * 15.0, type)]);

void main() {
  test('subsolar point at the solstices', () {
    final june = subsolar(DateTime.utc(2026, 6, 21, 12));
    expect(june.lat, closeTo(23.44, 0.5));
    expect(june.lon, closeTo(0, 2.5)); // the equation of time moves noon by ~2 minutes
    final dec = subsolar(DateTime.utc(2026, 12, 21, 12));
    expect(dec.lat, closeTo(-23.44, 0.5));
  });

  test('latLonToUnit round-trips and matches the sun frame', () {
    for (final (lat, lon) in [(0.0, 0.0), (40.5, 29.0), (-33.9, 151.2), (89.0, -179.0), (-60.0, 120.0)]) {
      final v = latLonToUnit(lat, lon);
      expect(v.length, closeTo(1, 1e-6)); // Vector3 is float32, as in lib/scene/sun.dart
      final back = unitToLatLon(v);
      expect(back.lat, closeTo(lat, 1e-3));
      expect(back.lon, closeTo(lon, 1e-3));
    }
    final e = latLonToUnit(0, 90);
    expect(e.x, closeTo(1, 1e-6)); // lon 90E = +x, as lib/scene/sun.dart
  });

  test('the point facing the camera projects to the disk centre; the far side is hidden', () {
    final p = projectToDisk(40.5, 29.0, 29.0 * 3.141592653589793 / 180, 40.5 * 3.141592653589793 / 180);
    expect(p.x, closeTo(0, 1e-6));
    expect(p.y, closeTo(0, 1e-6));
    expect(p.facing, greaterThan(0));
    final back = projectToDisk(-40.5, -151.0, 29.0 * 3.141592653589793 / 180, 40.5 * 3.141592653589793 / 180);
    expect(back.facing, lessThan(0));
    // north is up on screen
    final north = projectToDisk(60, 29, 29.0 * 3.141592653589793 / 180, 0);
    expect(north.y, lessThan(0));
  });

  test('echoes: at most 16, and the player\'s city is always among them', () {
    final sky = skyOf(20);
    final echoes = pickEchoes(sky, 'c19');
    expect(echoes.length, maxEchoes);
    expect(echoes.where((e) => e.mine).length, 1);
    expect(echoes.firstWhere((e) => e.mine).lat, sky.cities[19].lat);
    expect(pickEchoes(skyOf(13), 'c3').length, 13);
    expect(pickEchoes(skyOf(13), null).where((e) => e.mine), isEmpty);
    expect(pickEchoes(null, 'c3'), isEmpty);
  });

  test('globe uniforms: uLow is 1 on Low only; 16 echo slots; render scales', () {
    List<double> u(QualityTier tier, List<SkyEcho> echoes) =>
        globeUniforms(target: const Size(400, 800), time: 3, yaw: 0.5, pitch: 0.2, utc: DateTime.utc(2026, 12, 9, 18), echoes: echoes, tier: tier);
    expect(u(QualityTier.low, const [])[globeULowIndex], 1);
    expect(u(QualityTier.medium, const [])[globeULowIndex], 0);
    expect(u(QualityTier.high, const [])[globeULowIndex], 0);
    final echoes = pickEchoes(skyOf(3), 'c1');
    final all = u(QualityTier.medium, echoes);
    expect(all.length, 16 + 4 * maxEchoes);
    expect(all[12], 1); // uHasMine
    expect(all[16 + 3], echoCode('fog'));
    expect(all[16 + 4 * 3 + 3], 0); // empty slot
    expect(globeRenderScale(QualityTier.low), 0.5);
    expect(globeRenderScale(QualityTier.medium), 0.6);
    expect(globeRenderScale(QualityTier.high), 0.8);
    expect(echoCode('clear_night'), 3);
    expect(echoCode('heat'), 0);
    expect(echoCode(null), 0);
  });
}
