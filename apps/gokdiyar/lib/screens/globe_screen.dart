import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import '../quality/tier.dart';
import '../species/plate_view.dart';
import '../world/globe_view.dart';
import '../world/sky_echo.dart';

/// The planet: it turns slowly (one revolution in 90 s, still when the
/// device asks for less motion), can be dragged, and shows the real day and
/// night now, Mistcoast, and the live sky over the camp cities.
class GlobeScreen extends ConsumerStatefulWidget {
  const GlobeScreen({super.key, this.tier = QualityTier.medium});
  final QualityTier tier;

  @override
  ConsumerState<GlobeScreen> createState() => _GlobeScreenState();
}

class _GlobeScreenState extends ConsumerState<GlobeScreen> with SingleTickerProviderStateMixin {
  late final Ticker _ticker;
  // Mistcoast faces the camera when the globe opens.
  double _yaw = mistcoastLon * math.pi / 180;
  double _pitch = 0.42;
  Duration _last = Duration.zero;
  bool _dragging = false;
  bool _still = false;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_tick);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _still = MediaQuery.disableAnimationsOf(context);
    if (_still && _ticker.isActive) _ticker.stop();
    if (!_still && !_ticker.isActive) _ticker.start();
  }

  void _tick(Duration elapsed) {
    if (elapsed < _last) _last = Duration.zero;
    final dt = math.min((elapsed - _last).inMicroseconds / 1e6, 0.1);
    if (dt < 1 / 31) return; // ~30 frames a second
    _last = elapsed;
    if (_dragging) return;
    // Eastward spin: the longitude facing us decreases.
    setState(() => _yaw -= globeSpinRadPerSecond * dt);
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final myCity = ref.watch(gameProvider).state?.player.city;
    final echoes = pickEchoes(ref.watch(skyProvider).value, myCity);
    final utc = ref.watch(clockProvider)().toUtc();
    final hasMine = echoes.any((e) => e.mine);
    return Scaffold(
      backgroundColor: const Color(0xFF05060F),
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        foregroundColor: paper,
        elevation: 0,
        scrolledUnderElevation: 0,
        title: Text(l.globeTitle, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 24)),
      ),
      body: LayoutBuilder(builder: (context, c) {
        final r = math.max(1.0, math.min(c.maxWidth, c.maxHeight) * globeRadiusShare);
        return Stack(fit: StackFit.expand, children: [
          GestureDetector(
            key: const Key('globe-drag'),
            behavior: HitTestBehavior.opaque,
            onPanStart: (_) => _dragging = true,
            onPanEnd: (_) => _dragging = false,
            onPanCancel: () => _dragging = false,
            onPanUpdate: (d) => setState(() {
              _yaw -= d.delta.dx / r;
              _pitch = (_pitch + d.delta.dy / r).clamp(-1.1, 1.1);
            }),
            child: GlobeView(yaw: _yaw, pitch: _pitch, utc: utc, echoes: echoes, tier: widget.tier, mistcoastLabel: l.globeMistcoast),
          ),
          if (hasMine)
            Positioned(
              left: 24,
              right: 24,
              bottom: 20,
              child: SafeArea(
                top: false,
                child: IgnorePointer(
                  child: Text(
                    l.globeEchoMine,
                    key: const Key('globe-echo-mine'),
                    textAlign: TextAlign.center,
                    style: TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: 14, color: paper.withValues(alpha: 0.85)),
                  ),
                ),
              ),
            ),
        ]);
      }),
    );
  }
}
