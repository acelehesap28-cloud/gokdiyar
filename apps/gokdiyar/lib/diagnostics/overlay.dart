import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../quality/tier.dart';

/// Small on-screen readout for the G0 gate: fps, frame time, tier, renderer guess.
class DiagnosticsOverlay extends StatefulWidget {
  const DiagnosticsOverlay({super.key, required this.tier});
  final QualityTier tier;

  @override
  State<DiagnosticsOverlay> createState() => _DiagnosticsOverlayState();
}

class _DiagnosticsOverlayState extends State<DiagnosticsOverlay> {
  final _times = <Duration>[];
  String _text = '…';

  @override
  void initState() {
    super.initState();
    SchedulerBinding.instance.addTimingsCallback(_onTimings);
  }

  void _onTimings(List<ui.FrameTiming> timings) {
    for (final t in timings) {
      _times.add(t.totalSpan);
    }
    if (_times.length < 30) return;
    final avgUs = _times.fold<int>(0, (s, d) => s + d.inMicroseconds) / _times.length;
    final fps = avgUs > 0 ? (1e6 / avgUs).clamp(0, 120) : 0;
    _times.clear();
    // ImageFilter.shader only works on Impeller, so it doubles as a renderer probe.
    final renderer = ui.ImageFilter.isShaderFilterSupported ? 'Impeller' : 'Skia';
    if (mounted) setState(() => _text = '${fps.toStringAsFixed(0)} fps · ${(avgUs / 1000).toStringAsFixed(1)} ms · ${widget.tier.name} · $renderer');
  }

  @override
  void dispose() {
    SchedulerBinding.instance.removeTimingsCallback(_onTimings);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: DecoratedBox(
          decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.35), borderRadius: BorderRadius.circular(8)),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Text(_text, style: const TextStyle(color: Colors.white, fontSize: 11, fontFeatures: [ui.FontFeature.tabularFigures()])),
          ),
        ),
      );
}
