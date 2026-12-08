import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/format/casing.dart';

void main() {
  const tr = Locale('tr'), en = Locale('en');
  test('Turkish upper case keeps dotted and dotless i apart', () {
    expect(trUpper('istanbul ılık', tr), 'İSTANBUL ILIK');
    expect(trUpper('kamp ateşi', tr), 'KAMP ATEŞİ');
  });
  test('Turkish lower case', () {
    expect(trLower('İZMİR', tr), 'izmir');
    expect(trLower('ISPARTA', tr), 'ısparta');
  });
  test('English keeps the default rules', () {
    expect(trUpper('istanbul', en), 'ISTANBUL');
    expect(trLower('IZMIR', en), 'izmir');
  });
}
