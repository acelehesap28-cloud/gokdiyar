import 'dart:math' as math;

import 'package:vector_math/vector_math.dart';

/// Solar declination in degrees for [utc] (cosine approximation, ±0.5°).
double sunDeclinationDeg(DateTime utc) {
  final n = _dayOfYear(utc);
  return -23.44 * math.cos(2 * math.pi / 365 * (n + 10));
}

/// Longitude (degrees, east positive) where the sun is overhead at [utc],
/// including the equation of time.
double subsolarLongitudeDeg(DateTime utc) {
  final n = _dayOfYear(utc);
  final b = 2 * math.pi * (n - 81) / 364;
  final eotMinutes = 9.87 * math.sin(2 * b) - 7.53 * math.cos(b) - 1.5 * math.sin(b);
  final hours = utc.hour + utc.minute / 60 + utc.second / 3600;
  var lon = -15 * (hours - 12 + eotMinutes / 60);
  lon = ((lon + 540) % 360) - 180;
  return lon;
}

/// Unit vector to the sun in the planet frame: y = north pole, lon 0 = +z, lon +90°E = +x.
Vector3 sunDirection(DateTime utc) {
  final d = sunDeclinationDeg(utc) * math.pi / 180;
  final l = subsolarLongitudeDeg(utc) * math.pi / 180;
  return Vector3(math.cos(d) * math.sin(l), math.sin(d), math.cos(d) * math.cos(l));
}

double _dayOfYear(DateTime utc) {
  final u = utc.toUtc();
  final start = DateTime.utc(u.year, 1, 1);
  return u.difference(start).inSeconds / 86400 + 1;
}
