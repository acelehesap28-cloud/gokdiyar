import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import '../model/sync.dart';
import '../species/catalog.dart';
import '../species/plate_view.dart';
import 'discovery_view.dart' show weatherWord;
import 'species_page.dart';

/// Every approved species, grouped by the weather it lives in. A found one
/// shows its thumbnail and name; one not found yet is a blank sheet of paper
/// with only the number of explorers who found it. No silhouettes, no blur,
/// no completion percentage.
class AtlasScreen extends ConsumerWidget {
  const AtlasScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final atlas = ref.watch(gameProvider).state?.atlas ?? const <AtlasEntry>[];
    final catalog = ref.watch(speciesCatalogProvider).value;
    const order = ['fog', 'rain', 'clear_night', ''];
    final groups = <String, List<AtlasEntry>>{for (final w in order) w: []};
    for (final e in atlas) {
      final w = catalog?.byId(e.id)?.weather ?? '';
      (groups[w] ?? groups[''])!.add(e);
    }
    return Scaffold(
      backgroundColor: paper,
      appBar: AppBar(
        backgroundColor: paper,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0,
        title: Text(l.atlasTitle, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 24)),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 32),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(l.atlasIntro, style: TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: 15, height: 1.35, color: ink.withValues(alpha: 0.75))),
          if (atlas.isEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 28),
              child: Text(l.atlasEmpty, key: const Key('atlas-empty'), textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'Caveat', fontSize: 24, color: ink)),
            ),
          for (final w in order)
            if (groups[w]!.isNotEmpty) ...[
              const SizedBox(height: 22),
              Text(weatherWord(l, w), style: const TextStyle(fontFamily: 'Caveat', fontSize: 26, color: ink)),
              const SizedBox(height: 8),
              LayoutBuilder(builder: (context, c) {
                const gap = 10.0;
                final cols = c.maxWidth >= 560 ? 4 : 3;
                final width = (c.maxWidth - gap * (cols - 1)) / cols;
                return Wrap(spacing: gap, runSpacing: 14, children: [
                  for (final e in groups[w]!) SizedBox(width: width, child: _AtlasCard(entry: e, info: catalog?.byId(e.id))),
                ]);
              }),
            ],
        ]),
      ),
    );
  }
}

class _AtlasCard extends StatelessWidget {
  const _AtlasCard({required this.entry, required this.info});
  final AtlasEntry entry;
  final SpeciesInfo? info;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    if (!entry.found) {
      return Column(key: Key('atlas-blank-${entry.id}'), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        AspectRatio(
          aspectRatio: 3 / 4,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: const Color(0xFFF7F0E2),
              borderRadius: BorderRadius.circular(4),
              border: Border.all(color: paperEdge),
            ),
            child: Padding(
              padding: const EdgeInsets.all(8),
              child: Center(
                child: Text(
                  l.atlasFinders(entry.finders),
                  textAlign: TextAlign.center,
                  style: TextStyle(fontFamily: 'Caveat', fontSize: 18, height: 1.1, color: ink.withValues(alpha: 0.55)),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 22),
      ]);
    }
    return InkWell(
      key: Key('atlas-found-${entry.id}'),
      borderRadius: BorderRadius.circular(4),
      onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => SpeciesPage(speciesId: entry.id))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        AspectRatio(
          aspectRatio: 3 / 4,
          child: DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(4),
              boxShadow: const [BoxShadow(color: Color(0x332A211A), blurRadius: 6, offset: Offset(0, 3))],
            ),
            child: SpeciesPlate(info: info, thumb: true),
          ),
        ),
        const SizedBox(height: 5),
        SizedBox(
          height: 17,
          child: Text(
            entry.name ?? '',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontFamily: 'Fraunces', fontSize: 13, color: ink),
          ),
        ),
      ]),
    );
  }
}
