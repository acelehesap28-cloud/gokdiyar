import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import 'diagnostics/overlay.dart';
import 'hud/clock_text.dart';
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
/// Starts on Medium; once the scene draws, skips warm-up frames, measures
/// 120 frames (or what it has after 8 s) and settles on a tier.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  QualityTier _tier = QualityTier.medium;
  final _probe = TierProbe();
  bool _measuring = false;
  Timer? _timeout;
  int _logged = 0;
  Weather _weather = Weather.clear;

  void _startMeasuring() {
    if (_measuring || _probe.done) return;
    _measuring = true;
    SchedulerBinding.instance.addTimingsCallback(_collect);
    _timeout = Timer(const Duration(seconds: 8), () => _settle(_probe.decideEarly()));
  }

  void _collect(List<ui.FrameTiming> t) {
    for (final f in t) {
      _probe.add(f.rasterDuration);
      if (_logged++ < 200) {
        debugPrint('tierprobe build=${f.buildDuration.inMicroseconds} raster=${f.rasterDuration.inMicroseconds} '
            'total=${f.totalSpan.inMicroseconds} vsyncOverhead=${f.vsyncOverhead.inMicroseconds}');
      }
    }
    if (_probe.done) _settle(_probe.decide());
  }

  /// Ends measurement; a null tier keeps the current one.
  void _settle(QualityTier? tier) {
    if (!_measuring) return;
    _measuring = false;
    _timeout?.cancel();
    SchedulerBinding.instance.removeTimingsCallback(_collect);
    if (tier != null && mounted && tier != _tier) setState(() => _tier = tier);
  }

  void _onSceneFailed() {
    _settle(null);
    if (mounted && _tier != QualityTier.low) setState(() => _tier = QualityTier.low);
  }

  @override
  void dispose() {
    _settle(null);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        fit: StackFit.expand,
        children: [
          SceneView(tier: _tier, weather: _weather, onReady: _startMeasuring, onFailed: _onSceneFailed),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('SİS KIYISI · 41. GÜN', style: TextStyle(color: Colors.white, fontSize: 11, letterSpacing: 2, fontWeight: FontWeight.w700, shadows: _shadow)),
                  const ClockText(style: TextStyle(color: Colors.white, fontSize: 52, height: 1, shadows: _shadow)),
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
