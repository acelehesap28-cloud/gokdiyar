import 'dart:ui';

import 'package:intl/intl.dart';

const currencySymbol = {'sky_sterling': 'S£', 'academy_euro': 'A€'};

/// Milli-units → "1,2" (tr) / "1.2" (en): at most one decimal, no trailing zero.
String formatMilli(int milli, Locale locale) {
  final f = NumberFormat('#,##0.#', locale.toLanguageTag());
  return f.format((milli / 100).round() / 10);
}

/// Minor units of an in-game currency → "12,00 S£" / "27.30 A€".
String formatMinor(int minor, String currency, Locale locale) {
  final f = NumberFormat('#,##0.00', locale.toLanguageTag());
  return '${f.format(minor / 100)} ${currencySymbol[currency] ?? currency}';
}
