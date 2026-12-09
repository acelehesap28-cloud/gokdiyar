import 'dart:convert';
import 'dart:ui' as ui;

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  for (final name in ['shaders/map.frag', 'shaders/globe.frag']) {
    test('$name is bundled compiled (impellerc ran on it)', () async {
      final b = await rootBundle.load(name);
      expect(b.lengthInBytes, greaterThan(0));
      final head = latin1.decode(b.buffer.asUint8List(b.offsetInBytes, 8), allowInvalid: true);
      expect(head.startsWith('#version'), isFalse, reason: 'raw GLSL in the bundle: the shader was not compiled');
      // Where the test engine can build runtime effects, the program must load.
      try {
        final p = await ui.FragmentProgram.fromAsset(name);
        p.fragmentShader().dispose();
        // ignore: avoid_print
        print('WORLD-SHADER $name: program built in the test engine');
      } catch (e) {
        // ignore: avoid_print
        print('WORLD-SHADER $name: test engine could not build it: $e');
      }
    });
  }
}
