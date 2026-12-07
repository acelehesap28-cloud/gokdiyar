import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/diagnostics/fps.dart';
import 'package:gokdiyar/diagnostics/overlay.dart';
import 'package:gokdiyar/hud/clock_text.dart';
import 'package:gokdiyar/quality/tier.dart';

void main() {
  group('fpsFromVsyncStarts', () {
    test('60 Hz vsync gives 60 fps even if each frame takes only 5 ms', () {
      final stamps = [for (var i = 0; i < 31; i++) i * 16667];
      expect(fpsFromVsyncStarts(stamps), closeTo(60, 0.5));
    });
    test('dropped frames lower the rate', () {
      final stamps = [for (var i = 0; i < 31; i++) i * 33333];
      expect(fpsFromVsyncStarts(stamps), closeTo(30, 0.5));
    });
    test('fewer than two stamps → 0', () => expect(fpsFromVsyncStarts([5]), 0));
  });

  testWidgets('overlay shows the tier immediately, even with no frames (low tier is static)', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: DiagnosticsOverlay(tier: QualityTier.low)));
    expect(find.textContaining('low'), findsOneWidget);
  });

  testWidgets('HUD clock follows real time', (tester) async {
    var now = DateTime(2026, 12, 7, 14, 5);
    await tester.pumpWidget(MaterialApp(home: ClockText(now: () => now)));
    expect(find.text('14:05'), findsOneWidget);
    now = DateTime(2026, 12, 7, 15, 6);
    await tester.pump(const Duration(seconds: 2));
    expect(find.text('15:06'), findsOneWidget);
  });
}
