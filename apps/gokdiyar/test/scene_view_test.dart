import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/quality/tier.dart';
import 'package:gokdiyar/scene/scene_assets.dart';
import 'package:gokdiyar/scene/scene_view.dart';

Future<ui.FragmentProgram> throwingLoader() async => throw Exception('shader compile failed on this GPU');
Future<SceneImages> neverImages() async => throw StateError('images must not load when the shader failed');

void main() {
  test('render scale: medium 0.6, high 0.8 (spec §4.1)', () {
    expect(renderScale(QualityTier.medium), 0.6);
    expect(renderScale(QualityTier.high), 0.8);
  });

  test('offscreen size rounds and never collapses to zero', () {
    expect(offscreenSize(const Size(1080, 2340), 0.6), const Size(648, 1404));
    expect(offscreenSize(const Size(1, 1), 0.6), const Size(1, 1));
  });

  testWidgets('falls back to low tier when shader load throws', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: SceneView(tier: QualityTier.high, loader: throwingLoader, imagesLoader: neverImages, hour: 12)));
    await tester.pump();
    await tester.pump();
    expect(find.byType(LowTierScene), findsOneWidget);
    expect(find.byType(CustomPaint).evaluate().where((e) => (e.widget as CustomPaint).painter is ScenePainter), isEmpty);
  });

  testWidgets('reports a shader failure to the parent', (tester) async {
    var failed = false;
    await tester.pumpWidget(MaterialApp(
        home: SceneView(tier: QualityTier.medium, loader: throwingLoader, imagesLoader: neverImages, hour: 12, onFailed: () => failed = true)));
    await tester.pump();
    await tester.pump();
    expect(failed, isTrue);
  });

  testWidgets('tier changes keep the loaded scene; leaving low loads exactly once', (tester) async {
    var calls = 0;
    Future<ui.FragmentProgram> counting() async {
      calls++;
      throw Exception('no GPU in tests');
    }

    Widget at(QualityTier t) => MaterialApp(home: SceneView(tier: t, loader: counting, imagesLoader: neverImages, hour: 12));
    await tester.pumpWidget(at(QualityTier.low));
    await tester.pump();
    expect(calls, 0);
    await tester.pumpWidget(at(QualityTier.high)); // low → high: load
    await tester.pump();
    await tester.pumpWidget(at(QualityTier.medium)); // high → medium: same render path, no reload
    await tester.pump();
    expect(calls, 1);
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
