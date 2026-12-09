import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'app/bootstrap.dart';
import 'app/game_controller.dart';
import 'diagnostics/overlay.dart';
import 'l10n/app_localizations.dart';
import 'app/providers.dart';
import 'screens/camp.dart';
import 'screens/header_buttons.dart';
import 'screens/settings.dart';
import 'screens/onboarding.dart';
import 'hud/clock_text.dart';
import 'quality/tier.dart';
import 'scene/scene_view.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  final overrides = await bootstrap();
  runApp(ProviderScope(overrides: overrides, child: const GokdiyarApp()));
}

class GokdiyarApp extends StatelessWidget {
  const GokdiyarApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Gökdiyar',
        debugShowCheckedModeBanner: false,
        localizationsDelegates: const [
          AppLocalizations.delegate,
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
        ],
        supportedLocales: AppLocalizations.supportedLocales,
        theme: ThemeData(
          brightness: Brightness.dark,
          colorSchemeSeed: const Color(0xFFFFB36B),
          useMaterial3: true,
          fontFamily: 'Manrope',
        ),
        home: const OnboardingGate(child: HomeScreen()),
      );
}

/// Phase 0 home: the living scene, the HUD, and the diagnostics readout.
/// Starts on Medium; once the scene draws, skips warm-up frames, measures
/// 120 frames (or what it has after 8 s) and settles on a tier.
class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});
  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  late final AppLifecycleListener _life;

  @override
  void initState() {
    super.initState();
    // First sync on open; again (throttled to 30 s) whenever the app comes back.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(gameProvider.notifier).refresh(force: true);
      _reschedule();
    });
    _life = AppLifecycleListener(onResume: () {
      ref.read(gameProvider.notifier).refresh();
      _reschedule();
    });
  }

  /// Notifications are rebuilt in the device's current zone on every start and resume.
  void _reschedule() {
    if (!mounted) return;
    ref.read(schedulerProvider).reschedule(ref.read(prefsProvider), AppLocalizations.of(context)).catchError((Object e) {
      debugPrint('notifications: $e');
    });
  }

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
    _life.dispose();
    _settle(null);
    super.dispose();
  }

  /// The scene shows the camp city's real weather (debug builds can override it).
  Weather _sceneWeather() {
    if (kDebugMode && _weather != Weather.clear) return _weather;
    return switch (ref.watch(gameProvider).state?.weather.current) {
      'fog' => Weather.fog,
      'rain' => Weather.rain,
      _ => Weather.clear,
    };
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      body: Stack(
        fit: StackFit.expand,
        children: [
          SceneView(tier: _tier, weather: _sceneWeather(), onReady: _startMeasuring, onFailed: _onSceneFailed),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    const Expanded(
                      child: Text('SİS KIYISI · 41. GÜN', style: TextStyle(color: Colors.white, fontSize: 11, letterSpacing: 2, fontWeight: FontWeight.w700, shadows: _shadow)),
                    ),
                    HeaderButtons(tier: _tier),
                    IconButton(
                      key: const Key('open-settings'),
                      icon: const Icon(Icons.settings_outlined, color: Colors.white),
                      onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const SettingsScreen())),
                    ),
                  ]),
                  const ClockText(style: TextStyle(color: Colors.white, fontSize: 52, height: 1, shadows: _shadow)),
                  if (ref.watch(gameProvider).offline)
                    Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: DecoratedBox(
                        decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.45), borderRadius: BorderRadius.circular(10)),
                        child: Padding(
                          padding: const EdgeInsets.all(10),
                          child: Text(AppLocalizations.of(context).offlineBanner, style: const TextStyle(color: Colors.white, fontSize: 13)),
                        ),
                      ),
                    ),
                  const Spacer(),
                  const Flexible(flex: 3, child: SingleChildScrollView(child: CampPanel())),
                  if (kDebugMode)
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
