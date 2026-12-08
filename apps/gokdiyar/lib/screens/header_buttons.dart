import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../l10n/app_localizations.dart';
import 'atlas_screen.dart';
import 'mod_screen.dart';

/// The camp header's Atlas button, plus the moderation button for the
/// founder only (sync says `moderator`; the server checks again).
class HeaderButtons extends ConsumerWidget {
  const HeaderButtons({super.key, this.color = Colors.white});
  final Color color;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final moderator = ref.watch(gameProvider).state?.moderator ?? false;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      if (moderator)
        IconButton(
          key: const Key('open-mod'),
          tooltip: l.modTitle,
          icon: Icon(Icons.shield_outlined, color: color),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const ModScreen())),
        ),
      IconButton(
        key: const Key('open-atlas'),
        tooltip: l.atlasTitle,
        icon: Icon(Icons.auto_stories_outlined, color: color),
        onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const AtlasScreen())),
      ),
    ]);
  }
}
