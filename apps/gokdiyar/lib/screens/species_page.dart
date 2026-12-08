import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../format/casing.dart';
import '../l10n/app_localizations.dart';
import '../species/living_plate.dart';
import '../species/plate_view.dart';
import 'discovery_view.dart' show creditLine, nameTag, rarityWord, weatherWord;
import 'name_sheet.dart';
import 'refusals.dart';

/// "2026-12-07" in the reader's own long date form; the raw day if that fails.
String longDay(String day, Locale locale) {
  try {
    return DateFormat.yMMMMd(locale.toLanguageTag()).format(DateTime.parse(day));
  } catch (_) {
    return day;
  }
}

/// One species: its living plate, name, habitat and field note, who found it
/// first, the day you found it, naming (for the first finder) and reports.
class SpeciesPage extends ConsumerWidget {
  const SpeciesPage({super.key, required this.speciesId});
  final String speciesId;

  Future<void> _report(BuildContext context, WidgetRef ref, String target) async {
    final l = AppLocalizations.of(context);
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: paper,
        title: Text(target == 'name' ? l.reportNameTitle : l.reportPlateTitle, style: const TextStyle(fontFamily: 'Fraunces', color: ink)),
        content: Text(l.reportBody, style: const TextStyle(color: ink)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.reportCancel)),
          FilledButton(key: const Key('report-confirm'), onPressed: () => Navigator.pop(ctx, true), child: Text(l.reportSend)),
        ],
      ),
    );
    if (yes != true || !context.mounted) return;
    await ref.read(gameProvider.notifier).act({'type': 'report', 'target': target, 'speciesId': speciesId});
    if (!context.mounted) return;
    final view = ref.read(gameProvider);
    final refusal = view.lastRefusal;
    final waiting = view.offline ||
        ref.read(gameProvider.notifier).queued((b) => b['type'] == 'report' && b['target'] == target && b['speciesId'] == speciesId);
    final msg = refusal != null ? refusalText(l, refusal) : (waiting ? l.reportQueued : l.reportThanks);
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context);
    final entry = ref.watch(gameProvider).state?.atlasEntry(speciesId);
    final info = ref.watch(speciesCatalogProvider).value?.byId(speciesId);
    final text = info?.text(locale);
    final e = entry != null && entry.found ? entry : null;
    final found = e != null;
    final tag = nameTag(l, e?.nameState);
    final credit = e == null ? null : creditLine(l, e);
    final muted = ink.withValues(alpha: 0.6);

    return Scaffold(
      backgroundColor: paper,
      appBar: AppBar(backgroundColor: paper, foregroundColor: ink, elevation: 0, scrolledUnderElevation: 0),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: const Color(0xFFFBF6EC),
                  borderRadius: BorderRadius.circular(3),
                  boxShadow: const [BoxShadow(color: Color(0x402A211A), blurRadius: 18, offset: Offset(0, 8))],
                ),
                child: AspectRatio(aspectRatio: 3 / 4, child: found ? SpeciesArt(info: info) : const PaperPlate(habitat: null)),
              ),
            ),
          ),
          const SizedBox(height: 20),
          if (info != null)
            Text(
              trUpper('${weatherWord(l, info.weather)} · ${rarityWord(l, info.rarity)}', locale),
              style: TextStyle(color: muted, fontSize: 11, letterSpacing: 2.2, fontWeight: FontWeight.w600),
            ),
          if (e != null) ...[
            const SizedBox(height: 6),
            Wrap(crossAxisAlignment: WrapCrossAlignment.center, spacing: 10, runSpacing: 4, children: [
              Text(e.name ?? l.discoveryUnnamed, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 28, height: 1.15, color: ink)),
              if (tag != null)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 2),
                  decoration: BoxDecoration(border: Border.all(color: paperEdge), borderRadius: BorderRadius.circular(20)),
                  child: Text(tag, style: TextStyle(fontSize: 12, color: muted)),
                ),
            ]),
          ],
          if (text != null) ...[
            const SizedBox(height: 10),
            Text(text.habitat, style: TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: 16, color: ink.withValues(alpha: 0.8))),
            if (found) ...[
              const SizedBox(height: 14),
              Text(text.note, style: const TextStyle(fontFamily: 'Caveat', fontSize: 23, height: 1.25, color: ink)),
            ],
          ],
          if (e != null) ...[
            const SizedBox(height: 18),
            const Divider(color: paperEdge),
            if (credit != null)
              Padding(padding: const EdgeInsets.only(top: 6), child: Text(credit, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 16, color: ink))),
            if (e.myDay != null)
              Padding(padding: const EdgeInsets.only(top: 4), child: Text(l.speciesMyDay(longDay(e.myDay!, locale)), style: TextStyle(color: muted))),
            if (e.nameState == 'pending_mine')
              Padding(padding: const EdgeInsets.only(top: 10), child: Text(l.namePending, style: const TextStyle(color: ink))),
            if (e.nameState == 'rejected_mine')
              Padding(padding: const EdgeInsets.only(top: 10), child: Text(l.speciesRejectedMine, style: const TextStyle(color: ink))),
            if (e.canName)
              Padding(
                padding: const EdgeInsets.only(top: 16),
                child: FilledButton(
                  key: const Key('species-name-it'),
                  style: FilledButton.styleFrom(backgroundColor: ink, foregroundColor: paper, padding: const EdgeInsets.symmetric(vertical: 14)),
                  onPressed: () => showNameSheet(context, speciesId),
                  child: Text(l.speciesNameIt, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 17)),
                ),
              ),
            const SizedBox(height: 24),
            Wrap(spacing: 4, children: [
              // Only someone else's approved name can be reported, and only a painted plate.
              if (e.nameState == 'approved' && e.credit != 'me')
                TextButton.icon(
                  key: const Key('report-name'),
                  style: TextButton.styleFrom(foregroundColor: muted),
                  icon: const Icon(Icons.outlined_flag, size: 18),
                  label: Text(l.reportName),
                  onPressed: () => _report(context, ref, 'name'),
                ),
              if (info?.hasPlate ?? false)
                TextButton.icon(
                  key: const Key('report-plate'),
                  style: TextButton.styleFrom(foregroundColor: muted),
                  icon: const Icon(Icons.outlined_flag, size: 18),
                  label: Text(l.reportPlate),
                  onPressed: () => _report(context, ref, 'plate'),
                ),
            ]),
          ],
        ]),
      ),
    );
  }
}
