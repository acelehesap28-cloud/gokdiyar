import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../quality/tier.dart';
import 'fps.dart';

/// Small on-screen readout for the G0 gate: fps, frame time, tier, renderer guess.
/// Tier and renderer show immediately; fps/ms appear once 30 frames were drawn
/// (a static low-tier scene may never produce them — that is reported as "—").
class DiagnosticsOverlay extends StatefulWidget {
  const DiagnosticsOverlay({super.key, required this.tier});
  final QualityTier tier;

  @override
  State<DiagnosticsOverlay> createState() => _DiagnosticsOverlayState();
}

class _DiagnosticsOverlayState extends State<DiagnosticsOverlay> {
  final _vsync = <int>[];
  final _spans = <Duration>[];
  String _perf = '— fps';

  @override
  void initState() {
    super.initState();
    SchedulerBinding.instance.addTimingsCallback(_onTimings);
  }

  void _onTimings(List<ui.FrameTiming> timings) {
    for (final t in timings) {
      _vsync.add(t.timestampInMicroseconds(ui.FramePhase.vsyncStart));
      _spans.add(t.totalSpan);
    }
    if (_vsync.length < 31) return;
    final fps = fpsFromVsyncStarts(_vsync);
    final avgMs = _spans.fold<int>(0, (s, d) => s + d.inMicroseconds) / _spans.length / 1000;
    _vsync.clear();
    _spans.clear();
    if (mounted) setState(() => _perf = '${fps.toStringAsFixed(0)} fps · ${avgMs.toStringAsFixed(1)} ms');
  }

  @override
  void dispose() {
    SchedulerBinding.instance.removeTimingsCallback(_onTimings);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // ImageFilter.shader only works on Impeller, so it doubles as a renderer probe.
    final renderer = ui.ImageFilter.isShaderFilterSupported ? 'Impeller' : 'Skia';
    return IgnorePointer(
      child: DecoratedBox(
        decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.35), borderRadius: BorderRadius.circular(8)),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          child: Text('$_perf · ${widget.tier.name} · $renderer',
              style: const TextStyle(color: Colors.white, fontSize: 11, fontFeatures: [ui.FontFeature.tabularFigures()])),
        ),
      ),
    );
  }
}
