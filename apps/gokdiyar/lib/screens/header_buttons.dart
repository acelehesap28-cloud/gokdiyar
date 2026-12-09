import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../l10n/app_localizations.dart';
import '../quality/tier.dart';
import '../world/world_flags.dart';
import 'atlas_screen.dart';
import 'globe_screen.dart';
import 'map_screen.dart';
import 'mod_screen.dart';

/// The camp header's Atlas button, the camp map and globe buttons once their
/// art is approved ([worldArtApprovedProvider]), plus the moderation button
/// for the founder only (sync says `moderator`; the server checks again).
class HeaderButtons extends ConsumerWidget {
  const HeaderButtons({super.key, this.color = Colors.white, this.tier = QualityTier.medium});
  final Color color;

  /// The measured quality tier, passed on to the map and the globe.
  final QualityTier tier;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final moderator = ref.watch(gameProvider).state?.moderator ?? false;
    final world = ref.watch(worldArtApprovedProvider);
    return Row(mainAxisSize: MainAxisSize.min, children: [
      if (moderator)
        IconButton(
          key: const Key('open-mod'),
          tooltip: l.modTitle,
          icon: Icon(Icons.shield_outlined, color: color),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ModScreen())),
        ),
      if (world) ...[
        IconButton(
          key: const Key('open-map'),
          tooltip: l.mapTitle,
          icon: Icon(Icons.map_outlined, color: color),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => MapScreen(tier: tier))),
        ),
        IconButton(
          key: const Key('open-globe'),
          tooltip: l.globeTitle,
          icon: Icon(Icons.public, color: color),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => GlobeScreen(tier: tier))),
        ),
      ],
      IconButton(
        key: const Key('open-atlas'),
        tooltip: l.atlasTitle,
        icon: Icon(Icons.auto_stories_outlined, color: color),
        onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const AtlasScreen())),
      ),
    ]);
  }
}
