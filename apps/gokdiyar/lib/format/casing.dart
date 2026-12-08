import 'dart:ui';

/// Upper case that keeps Turkish dotted/dotless i apart (i→İ, ı→I) in Turkish
/// and Azerbaijani; other locales use the default rules.
String trUpper(String s, Locale locale) {
  if (!_turkic(locale)) return s.toUpperCase();
  return s.replaceAll('i', 'İ').replaceAll('ı', 'I').toUpperCase();
}

/// Lower case with Turkish rules (İ→i, I→ı) in Turkish and Azerbaijani.
String trLower(String s, Locale locale) {
  if (!_turkic(locale)) return s.toLowerCase();
  return s.replaceAll('İ', 'i').replaceAll('I', 'ı').toLowerCase();
}

bool _turkic(Locale l) => l.languageCode == 'tr' || l.languageCode == 'az';
