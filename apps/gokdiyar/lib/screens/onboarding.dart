import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import '../model/sync.dart';
import 'privacy.dart';

export 'privacy.dart' show privacyNoticeVersion, privacyPrefKey, noticeProvider;

/// Shows the privacy notice (once per version), then the camp-city choice
/// until the server knows the player's city; after that, [child].
class OnboardingGate extends ConsumerStatefulWidget {
  const OnboardingGate({super.key, required this.child});
  final Widget child;
  @override
  ConsumerState<OnboardingGate> createState() => _OnboardingGateState();
}

class _OnboardingGateState extends ConsumerState<OnboardingGate> {
  late final AppLifecycleListener _life;
  bool _kicked = false;

  @override
  void initState() {
    super.initState();
    // Crash reports follow the stored choice (off unless the player opted in).
    if (ref.read(noticeProvider)) ref.read(crashReportsProvider)(ref.read(prefsProvider).getBool(crashPrefKey) ?? false);
    _life = AppLifecycleListener(onResume: () => ref.read(gameProvider.notifier).refresh());
  }

  @override
  void dispose() {
    _life.dispose();
    super.dispose();
  }

  /// Loads the first state once whenever there is none (start, after deletion).
  void _kick() {
    if (_kicked) return;
    _kicked = true;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      await ref.read(gameProvider.notifier).refresh(force: true);
      _kicked = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (!ref.watch(noticeProvider)) {
      return PrivacyScreen(onAccept: (crash) => ref.read(noticeProvider.notifier).accept(crashReports: crash));
    }
    final view = ref.watch(gameProvider);
    final s = view.state;
    if (s == null) {
      if (view.offline) return _OfflineStart(onRetry: () => ref.read(gameProvider.notifier).refresh(force: true));
      _kick();
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (s.player.city == null) return CityPicker(cities: s.cities);
    return widget.child;
  }
}

class _OfflineStart extends StatelessWidget {
  const _OfflineStart({required this.onRetry});
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Text(l.offlineBanner, textAlign: TextAlign.center),
            const SizedBox(height: 16),
            FilledButton(key: const Key('gate-retry'), onPressed: onRetry, child: Text(l.retry)),
          ]),
        ),
      ),
    );
  }
}

const _turkey = {'ist', 'ank', 'izm', 'ant', 'brs', 'trb', 'erz', 'dyb', 'kny'};

class CityPicker extends ConsumerWidget {
  const CityPicker({super.key, required this.cities});
  final List<City> cities;

  Future<void> _confirm(BuildContext context, WidgetRef ref, City c) async {
    final l = AppLocalizations.of(context);
    final yes = await showModalBottomSheet<bool>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(l.cityConfirmTitle(c.name), style: const TextStyle(fontFamily: 'Fraunces', fontSize: 24)),
            const SizedBox(height: 8),
            Text(l.cityConfirmBody),
            const SizedBox(height: 20),
            Row(mainAxisAlignment: MainAxisAlignment.end, children: [
              TextButton(key: const Key('city-confirm-no'), onPressed: () => Navigator.pop(ctx, false), child: Text(l.cityConfirmNo)),
              const SizedBox(width: 8),
              FilledButton(key: const Key('city-confirm-yes'), onPressed: () => Navigator.pop(ctx, true), child: Text(l.cityConfirmYes)),
            ]),
          ]),
        ),
      ),
    );
    if (yes == true) await ref.read(gameProvider.notifier).act({'type': 'set_city', 'city': c.id});
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final tr = cities.where((c) => _turkey.contains(c.id)).toList();
    final world = cities.where((c) => !_turkey.contains(c.id)).toList();
    Widget group(String title, List<City> list) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.fromLTRB(20, 20, 20, 6), child: Text(title, style: Theme.of(context).textTheme.titleSmall)),
          for (final c in list) ListTile(title: Text(c.name), onTap: () => _confirm(context, ref, c)),
        ]);
    return Scaffold(
      body: SafeArea(
        child: ListView(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
            child: Text(l.cityTitle, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 30)),
          ),
          Padding(padding: const EdgeInsets.fromLTRB(20, 6, 20, 0), child: Text(l.citySubtitle)),
          group(l.cityGroupTurkey, tr),
          group(l.cityGroupWorld, world),
        ]),
      ),
    );
  }
}
