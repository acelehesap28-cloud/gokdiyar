import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../format/units.dart';
import '../l10n/app_localizations.dart';
import '../model/sync.dart';
import '../species/plate_view.dart';
import 'discovery_view.dart';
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
      _DiscoveryCard(s),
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
  const _Card({super.key, required this.title, required this.children});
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
  const _ActButton({super.key, required this.label, required this.body, this.enabled = true, this.onDone});
  final String label;
  final Map<String, dynamic> body;
  final bool enabled;

  /// Runs after the intent was sent and the state refreshed.
  final void Function(BuildContext context, WidgetRef ref)? onDone;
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
      if (mounted) widget.onDone?.call(context, ref);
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

/// Once a camp-local day something stirs near camp; after the find, its
/// thumbnail (or a paper placeholder) opens the plate.
class _DiscoveryCard extends ConsumerWidget {
  const _DiscoveryCard(this.s);
  final SyncState s;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final d = s.discovery;
    final today = d?.today;
    if (d == null || (!d.availableToday && today == null)) return const SizedBox.shrink();
    final l = AppLocalizations.of(context);
    const white = TextStyle(color: Colors.white);
    const soft = TextStyle(color: Colors.white70);
    if (today == null) {
      final stir = switch (s.weather.current) {
        'fog' => l.discoveryStirFog,
        'rain' => l.discoveryStirRain,
        'clear_night' => l.discoveryStirNight,
        _ => l.discoveryStir,
      };
      // A discover already waiting for the connection is never queued twice.
      final waiting = ref.read(gameProvider.notifier).queued((b) => b['type'] == 'discover');
      return _Card(key: const Key('discovery-card'), title: l.discoveryTitle, children: [
        Text(stir, style: white),
        if (waiting) Padding(padding: const EdgeInsets.only(top: 6), child: Text(l.discoveryQueued, key: const Key('discover-queued'), style: soft)),
        _ActButton(
          key: const Key('discover'),
          label: l.discoveryLook,
          body: const {'type': 'discover'},
          enabled: !waiting,
          // The find opens as its own calm moment: the plate develops out of the fog.
          onDone: (context, ref) {
            final found = ref.read(gameProvider).state?.discovery?.today;
            if (found != null) Navigator.of(context).push(DiscoveryView.route(found, reveal: true));
          },
        ),
      ]);
    }
    final info = ref.watch(speciesCatalogProvider).value?.byId(today.speciesId);
    final name = s.atlasEntry(today.speciesId)?.name ?? l.discoveryUnnamed;
    final nature = switch (info?.weather) {
      'fog' => l.discoveryFog,
      'rain' => l.discoveryRain,
      'clear_night' => l.discoveryNight,
      _ => null,
    };
    final rank = today.isFirst ? l.discoveryFirst : (today.isNew ? l.discoveryNew : l.discoveryAgain);
    return _Card(key: const Key('discovery-card'), title: l.discoveryTitle, children: [
      InkWell(
        key: const Key('discovery-open'),
        onTap: () => Navigator.of(context).push(DiscoveryView.route(today)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: 90, height: 120, child: SpeciesPlate(info: info, thumb: true)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(name, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 17, color: Colors.white)),
              if (nature != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(nature, style: soft)),
              Padding(padding: const EdgeInsets.only(top: 4), child: Text(rank, style: const TextStyle(color: Color(0xFFFFD58A)))),
            ]),
          ),
        ]),
      ),
    ]);
  }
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
      if (s.surveys.isEmpty) Text(l.surveysEmpty, style: const TextStyle(color: Colors.white70)),
      for (final v in s.surveys) SurveySellRow(survey: v, state: s),
      Text(l.currencyFootnote, style: const TextStyle(color: Colors.white54, fontSize: 12)),
    ]);
  }
}

/// One unsold survey: its title, the first-finder premium and a sell button
/// per patron that buys its category (price includes the premium).
class SurveySellRow extends StatelessWidget {
  const SurveySellRow({super.key, required this.survey, required this.state, this.showTitle = true});
  final Survey survey;
  final SyncState state;
  final bool showTitle;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final loc = Localizations.localeOf(context);
    final v = survey;
    String cat(String c) => switch (c) { 'species' => l.catSpecies, 'map' => l.catMap, 'route' => l.catRoute, 'botanical' => l.catBotanical, _ => c };
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (showTitle)
        Padding(
          padding: const EdgeInsets.only(top: 10),
          child: Text(v.speciesId == null ? cat(v.category) : (state.atlasEntry(v.speciesId!)?.name ?? cat(v.category)),
              style: const TextStyle(fontFamily: 'Fraunces', fontSize: 16, color: Colors.white)),
        ),
      if (v.premiumBp > 0) Text(l.surveyPremium(v.premiumBp ~/ 100), style: const TextStyle(color: Color(0xFFFFD58A))),
      for (final p in state.patrons)
        if (p.quotes[v.category] case final quote?)
          _ActButton(
            key: Key('sell-${v.id}-${p.id}'),
            // Same rounding as the server: floor(quote × (10000 + premium) / 10000).
            label: (p.id == 'sterling' ? l.sellSterling : l.sellAcademy)(formatMinor(quote * (10000 + v.premiumBp) ~/ 10000, p.currency, loc)),
            body: {'type': 'sell_survey', 'surveyId': v.id, 'patron': p.id},
            enabled: p.salesLeftToday > 0,
          ),
    ]);
  }
}
