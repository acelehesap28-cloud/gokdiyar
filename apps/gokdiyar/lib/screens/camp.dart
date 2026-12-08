import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../format/units.dart';
import '../l10n/app_localizations.dart';
import '../model/sync.dart';
import 'letters.dart';
import 'refusals.dart';

/// Everything the player does in the slice, laid over the living scene.
class CampPanel extends ConsumerWidget {
  const CampPanel({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final view = ref.watch(gameProvider);
    final s = view.state;
    if (s == null) return const SizedBox.shrink();
    final l = AppLocalizations.of(context);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const LetterCards(),
      if (view.lastRefusal != null) _Note(refusalText(l, view.lastRefusal!)),
      _JarCard(s),
      _DrawCard(s),
      _FogCard(s),
      _PatronCard(s),
    ]);
  }
}

String materialName(AppLocalizations l, String asset) => switch (asset) {
      'fog_silver' => l.matFogSilver,
      'rain_glass' => l.matRainGlass,
      'star_salt' => l.matStarSalt,
      'sun_amber' => l.matSunAmber,
      'frost_quartz' => l.matFrostQuartz,
      'wind_thread' => l.matWindThread,
      'fog_flask' => l.matFogFlask,
      _ => asset,
    };

String grantsText(BuildContext context, List<Grant> grants) {
  final l = AppLocalizations.of(context);
  final loc = Localizations.localeOf(context);
  return grants.map((g) => '${g.asset == 'fog_flask' ? g.amount : formatMilli(g.amount, loc)} ${materialName(l, g.asset)}').join(' · ');
}

class _Card extends StatelessWidget {
  const _Card({required this.title, required this.children});
  final String title;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Card(
        color: Colors.black.withValues(alpha: 0.55),
        margin: const EdgeInsets.only(top: 10),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 18, color: Colors.white)),
            const SizedBox(height: 6),
            ...children,
          ]),
        ),
      );
}

class _Note extends StatelessWidget {
  const _Note(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => _Card(title: '·', children: [Text(text, style: const TextStyle(color: Colors.white70))]);
}

/// A button that sends one intent and ignores taps until the answer arrives.
class _ActButton extends ConsumerStatefulWidget {
  const _ActButton({super.key, required this.label, required this.body, this.enabled = true});
  final String label;
  final Map<String, dynamic> body;
  final bool enabled;
  @override
  ConsumerState<_ActButton> createState() => _ActButtonState();
}

class _ActButtonState extends ConsumerState<_ActButton> {
  bool _busy = false;
  Future<void> _go() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await ref.read(gameProvider.notifier).act(widget.body);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 8),
        child: FilledButton(onPressed: widget.enabled && !_busy ? _go : null, child: Text(widget.label)),
      );
}

class _JarCard extends StatelessWidget {
  const _JarCard(this.s);
  final SyncState s;
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final grants = s.jars?.grants ?? const <Grant>[];
    return _Card(title: l.jarsTitle, children: [
      Text(grants.isEmpty ? l.jarsEmpty : grantsText(context, grants), style: const TextStyle(color: Colors.white)),
      if (s.jars?.witnessedNow ?? false) Text(l.jarsWitness, style: const TextStyle(color: Color(0xFFFFD58A))),
      _ActButton(key: const Key('claim-jars'), label: l.jarsClaim, body: const {'type': 'claim_jars'}, enabled: grants.isNotEmpty),
    ]);
  }
}

class _DrawCard extends StatelessWidget {
  const _DrawCard(this.s);
  final SyncState s;
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return _Card(title: l.drawTitle, children: [
      Text(s.draw.available ? grantsText(context, s.draw.grants) : l.drawTaken, style: const TextStyle(color: Colors.white)),
      if (s.draw.available) _ActButton(key: const Key('claim-draw'), label: l.drawClaim, body: const {'type': 'claim_draw'}),
    ]);
  }
}

class _FogCard extends StatelessWidget {
  const _FogCard(this.s);
  final SyncState s;
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final loc = Localizations.localeOf(context);
    final fog = s.balances['fog_silver'] ?? 0, rain = s.balances['rain_glass'] ?? 0, flasks = s.balances['fog_flask'] ?? 0;
    final now = s.serverTime;
    final craft = s.crafts.isEmpty ? null : s.crafts.first;
    return _Card(title: l.fogTitle, children: [
      Text('${formatMilli(fog, loc)} ${l.matFogSilver} · ${formatMilli(rain, loc)} ${l.matRainGlass} · $flasks ${l.matFogFlask}',
          style: const TextStyle(color: Colors.white)),
      if (s.fog.protectedMilli > 0) Text(l.fogProtected(formatMilli(s.fog.protectedMilli, loc)), style: const TextStyle(color: Colors.white70)),
      if (s.fog.tarnishingMilli > 0) Text(l.fogTarnishing(formatMilli(s.fog.tarnishingMilli, loc)), style: const TextStyle(color: Colors.white70)),
      Text(l.fogNextTarnish, style: const TextStyle(color: Colors.white54, fontSize: 12)),
      if (craft != null && craft.readyAt <= now)
        _ActButton(key: const Key('craft-collect'), label: l.craftReady, body: {'type': 'craft_collect', 'craftId': craft.id})
      else if (craft != null)
        Padding(padding: const EdgeInsets.only(top: 8), child: Text(l.craftWorking, style: const TextStyle(color: Colors.white70)))
      else
        _ActButton(key: const Key('craft-start'), label: l.craftFlask, body: const {'type': 'craft_start', 'recipe': 'fog_flask'}, enabled: fog >= 3000 && rain >= 1000),
      if (flasks > 0) _ActButton(key: const Key('flask-store'), label: l.flaskStore, body: const {'type': 'flask_store'}),
    ]);
  }
}

class _PatronCard extends StatelessWidget {
  const _PatronCard(this.s);
  final SyncState s;
  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final loc = Localizations.localeOf(context);
    String cat(String c) => switch (c) { 'species' => l.catSpecies, 'map' => l.catMap, 'route' => l.catRoute, 'botanical' => l.catBotanical, _ => c };
    String name(String id) => id == 'sterling' ? l.patronSterling : l.patronAcademy;
    return _Card(title: l.patronsTitle, children: [
      for (final p in s.patrons)
        Padding(
          padding: const EdgeInsets.only(top: 4),
          child: Text('${name(p.id)}: ${p.quotes.entries.map((e) => '${cat(e.key)} ${formatMinor(e.value, p.currency, loc)}').join(' · ')}',
              style: const TextStyle(color: Colors.white)),
        ),
      if (s.patrons.isNotEmpty) Text(l.patronSalesLeft(s.patrons.first.salesLeftToday), style: const TextStyle(color: Colors.white70)),
      Text(s.surveys.isEmpty ? l.surveysEmpty : '', style: const TextStyle(color: Colors.white70)),
      Text(l.currencyFootnote, style: const TextStyle(color: Colors.white54, fontSize: 12)),
    ]);
  }
}
