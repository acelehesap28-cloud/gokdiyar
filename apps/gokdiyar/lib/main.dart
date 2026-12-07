import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import 'diagnostics/overlay.dart';
import 'quality/tier.dart';
import 'scene/scene_view.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  runApp(const GokdiyarApp());
}

class GokdiyarApp extends StatelessWidget {
  const GokdiyarApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Gökdiyar',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(brightness: Brightness.dark, colorSchemeSeed: const Color(0xFFFFB36B), useMaterial3: true),
        home: const HomeScreen(),
      );
}

/// Phase 0 home: the living scene, the HUD, and the diagnostics readout.
/// Starts on Medium, measures 3 s of frames, then settles on a tier.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  QualityTier _tier = QualityTier.medium;
  final _samples = <Duration>[];
  bool _measuring = true;
  Weather _weather = Weather.clear;

  @override
  void initState() {
    super.initState();
    SchedulerBinding.instance.addTimingsCallback(_collect);
    Timer(const Duration(seconds: 4), _decide);
  }

  void _collect(List<ui.FrameTiming> t) {
    if (_measuring) _samples.addAll(t.map((f) => f.rasterDuration));
  }

  void _decide() {
    _measuring = false;
    SchedulerBinding.instance.removeTimingsCallback(_collect);
    final tier = _samples.isEmpty ? QualityTier.medium : pickTier(_samples);
    if (mounted && tier != _tier) setState(() => _tier = tier);
  }

  @override
  Widget build(BuildContext context) {
    final now = TimeOfDay.now();
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        fit: StackFit.expand,
        children: [
          SceneView(key: ValueKey(_tier), tier: _tier, weather: _weather),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('SİS KIYISI · 41. GÜN', style: TextStyle(color: Colors.white, fontSize: 11, letterSpacing: 2, fontWeight: FontWeight.w700, shadows: _shadow)),
                  Text(now.format(context), style: const TextStyle(color: Colors.white, fontSize: 52, height: 1, shadows: _shadow)),
                  const Spacer(),
                  Row(children: [
                    for (final w in Weather.values)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(const {Weather.clear: 'Açık', Weather.fog: 'Sis', Weather.rain: 'Yağmur'}[w]!),
                          selected: _weather == w,
                          onSelected: (_) => setState(() => _weather = w),
                        ),
                      ),
                  ]),
                  const SizedBox(height: 8),
                  DiagnosticsOverlay(tier: _tier),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

const _shadow = [Shadow(blurRadius: 12, color: Colors.black54)];
