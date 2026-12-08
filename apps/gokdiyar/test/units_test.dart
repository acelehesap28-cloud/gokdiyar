import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/format/units.dart';
import 'package:gokdiyar/l10n/app_localizations.dart';
import 'package:gokdiyar/screens/refusals.dart';

/// Mirrors components.schemas.ErrorCode in server/openapi.yaml.
const errorCodes = [
  'unauthorized', 'auth_unavailable', 'not_found', 'internal', 'misconfigured', 'RATE_LIMITED',
  'INVALID_REQUEST', 'PAYLOAD_TOO_LARGE', 'IDEMPOTENCY_CONFLICT', 'RETRY', 'FEEDS_UNAVAILABLE',
  'CITY_NOT_SET', 'RELOCATION_COOLDOWN', 'DRAW_ALREADY_CLAIMED', 'INSUFFICIENT_FUNDS', 'CRAFT_QUEUE_FULL',
  'CRAFT_NOT_READY', 'UNKNOWN_CRAFT', 'NO_FLASK', 'NOTHING_TO_PROTECT', 'SURVEY_NOT_FOUND',
  'SURVEY_ALREADY_SOLD', 'DAILY_SALE_CAP', 'PATRON_BUDGET_EXHAUSTED',
];

void main() {
  const tr = Locale('tr'), en = Locale('en');
  test('formatMilli in tr and en', () {
    expect(formatMilli(1234, tr), '1,2');
    expect(formatMilli(1234, en), '1.2');
    expect(formatMilli(2000, tr), '2');
    expect(formatMilli(50, en), '0.1');
    expect(formatMilli(0, en), '0');
  });
  test('formatMinor shows the in-game currency symbol', () {
    expect(formatMinor(1200, 'sky_sterling', tr), '12,00 S£');
    expect(formatMinor(2730, 'academy_euro', en), '27.30 A€');
  });
  test('every ErrorCode has a TR and EN sentence', () {
    for (final loc in [tr, en]) {
      final l = lookupAppLocalizations(loc);
      for (final c in errorCodes) {
        final s = refusalText(l, c);
        expect(s, isNot(l.errGeneric), reason: '$loc $c');
        expect(s.trim(), isNotEmpty);
      }
    }
  });
}
