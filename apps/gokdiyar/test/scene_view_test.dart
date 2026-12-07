import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/quality/tier.dart';
import 'package:gokdiyar/scene/scene_assets.dart';
import 'package:gokdiyar/scene/scene_view.dart';

Future<ui.FragmentProgram> throwingLoader() async => throw Exception('shader compile failed on this GPU');
Future<SceneImages> neverImages() async => throw StateError('images must not load when the shader failed');

void main() {
  testWidgets('falls back to low tier when shader load throws', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: SceneView(tier: QualityTier.high, loader: throwingLoader, imagesLoader: neverImages, hour: 12)));
    await tester.pump();
    await tester.pump();
    expect(find.byType(LowTierScene), findsOneWidget);
    expect(find.byType(CustomPaint).evaluate().where((e) => (e.widget as CustomPaint).painter is ScenePainter), isEmpty);
  });

  testWidgets('low tier never loads the shader', (tester) async {
    var called = false;
    Future<ui.FragmentProgram> spy() async {
      called = true;
      throw Exception('x');
    }

    await tester.pumpWidget(MaterialApp(home: SceneView(tier: QualityTier.low, loader: spy, hour: 22)));
    await tester.pump();
    expect(find.byType(LowTierScene), findsOneWidget);
    expect(called, isFalse);
  });
}
