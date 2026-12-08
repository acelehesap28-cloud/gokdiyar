import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../format/casing.dart';
import '../l10n/app_localizations.dart';
import '../model/sync.dart';
import '../species/living_plate.dart';
import '../species/plate_view.dart';
import 'camp.dart' show SurveySellRow;
import 'name_sheet.dart';

const _night = Color(0xFF14100D);
const _ember = Color(0xFF1B130E);
const _gold = Color(0xFFFFD58A);

String rarityWord(AppLocalizations l, String? r) => switch (r) {
      'rare' => l.rarityRare,
      'uncommon' => l.rarityUncommon,
      _ => l.rarityCommon,
    };

String weatherWord(AppLocalizations l, String? w) => switch (w) {
      'fog' => l.atlasFog,
      'rain' => l.atlasRain,
      'clear_night' => l.atlasNight,
      _ => l.atlasOther,
    };

/// The species name with its quiet tag (placeholder / under review).
String? nameTag(AppLocalizations l, String? state) => switch (state) {
      'fallback' || 'rejected_mine' => l.nameTagPlaceholder,
      'pending_mine' => l.nameTagPending,
      _ => null,
    };

/// The credit line for a found species, or null when there is none to show.
String? creditLine(AppLocalizations l, AtlasEntry e) => switch (e.credit) {
      'me' => l.creditMe,
      'handle' => e.handle == null ? null : l.creditHandle(e.handle!),
      'former' => l.creditFormer,
      _ => null,
    };

/// Today's find, as its own calm moment: the plate develops out of the fog,
/// then the name, the field note, and either the invitation to name it (first
/// finder) or the credit line, then the survey with its sell buttons.
/// No confetti, stingers or banners; rarity is one quiet word.
class DiscoveryView extends ConsumerStatefulWidget {
  const DiscoveryView({super.key, required this.find, this.reveal = false});
  final TodayFind find;

  /// Play the reveal (the first look); false when reopened from camp.
  final bool reveal;

  static Route<void> route(TodayFind f, {bool reveal = false}) => PageRouteBuilder<void>(
        transitionDuration: const Duration(milliseconds: 700),
        reverseTransitionDuration: const Duration(milliseconds: 400),
        pageBuilder: (_, __, ___) => DiscoveryView(find: f, reveal: reveal),
        transitionsBuilder: (_, a, __, child) => FadeTransition(opacity: CurvedAnimation(parent: a, curve: Curves.easeOut), child: child),
      );

  @override
  ConsumerState<DiscoveryView> createState() => _DiscoveryViewState();
}

class _DiscoveryViewState extends ConsumerState<DiscoveryView> with SingleTickerProviderStateMixin {
  // The words arrive after the plate has mostly developed.
  late final AnimationController _intro = AnimationController(
    vsync: this,
    duration: widget.reveal ? const Duration(milliseconds: 3400) : const Duration(milliseconds: 600),
  );
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _intro.value = 1;
    } else if (!_started) {
      _started = true;
      _intro.forward();
    }
  }

  @override
  void dispose() {
    _intro.dispose();
    super.dispose();
  }

  Animation<double> _phase(double from, double to) => CurvedAnimation(parent: _intro, curve: Interval(from, to, curve: Curves.easeOut));

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context);
    final s = ref.watch(gameProvider).state;
    final info = ref.watch(speciesCatalogProvider).value?.byId(widget.find.speciesId);
    final entry = s?.atlasEntry(widget.find.speciesId);
    final text = info?.text(locale);
    final survey = s?.surveys.where((v) => v.id == widget.find.surveyId).firstOrNull;
    final name = entry?.name ?? l.discoveryUnnamed;
    final tag = nameTag(l, entry?.nameState);
    final canName = widget.find.isFirst && (entry?.canName ?? false);
    final credit = entry == null || widget.find.isFirst ? null : creditLine(l, entry);
    final textStart = widget.reveal ? 0.55 : 0.0;

    return Scaffold(
      backgroundColor: _night,
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: RadialGradient(center: Alignment(0, -0.45), radius: 1.2, colors: [Color(0xFF2A211A), _ember, _night], stops: [0, 0.5, 1]),
        ),
        child: SafeArea(
          child: Stack(children: [
            SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(24, 48, 24, 32),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              FadeTransition(
                opacity: _phase(textStart, (textStart + 0.15).clamp(0, 1)),
                child: Text(
                  trUpper('${weatherWord(l, info?.weather)} · ${rarityWord(l, info?.rarity)}', locale),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.white.withValues(alpha: 0.6), fontSize: 11, letterSpacing: 2.4, fontWeight: FontWeight.w600),
                ),
              ),
              const SizedBox(height: 16),
              Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: _Mount(child: AspectRatio(aspectRatio: 3 / 4, child: SpeciesArt(info: info, reveal: widget.reveal))),
                ),
              ),
              const SizedBox(height: 24),
              FadeTransition(
                key: const Key('discovery-text'),
                opacity: _phase(textStart, 1),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Text(name, textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 30, height: 1.15, color: paper)),
                  if (tag != null)
                    Padding(padding: const EdgeInsets.only(top: 6), child: Center(child: _Tag(tag))),
                  const SizedBox(height: 6),
                  // Rarity stays a quiet word, no badge.
                  Text(rarityWord(l, info?.rarity), textAlign: TextAlign.center, style: TextStyle(color: Colors.white.withValues(alpha: 0.55), fontSize: 13, fontStyle: FontStyle.italic)),
                  if (text != null) ...[
                    const SizedBox(height: 14),
                    Text(text.habitat, textAlign: TextAlign.center, style: TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: 16, color: Colors.white.withValues(alpha: 0.8))),
                    const SizedBox(height: 18),
                    _NotePaper(label: l.discoveryFromNotebook, note: text.note),
                  ],
                  const SizedBox(height: 22),
                  if (canName) ...[
                    Text(l.discoveryInvite, textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 18, height: 1.35, color: paper)),
                    const SizedBox(height: 12),
                    Center(
                      child: FilledButton(
                        key: const Key('discovery-name'),
                        style: FilledButton.styleFrom(backgroundColor: paper, foregroundColor: ink, padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 14)),
                        onPressed: () => showNameSheet(context, widget.find.speciesId),
                        child: Text(l.discoveryNameButton, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 17)),
                      ),
                    ),
                  ] else if (credit != null)
                    Text(credit, textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'Caveat', fontSize: 24, color: _gold)),
                  if (survey != null && s != null) ...[
                    const SizedBox(height: 28),
                    Divider(color: Colors.white.withValues(alpha: 0.15)),
                    const SizedBox(height: 6),
                    Text(l.discoverySurvey, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 17, color: Colors.white)),
                    SurveySellRow(survey: survey, state: s, showTitle: false),
                    const SizedBox(height: 8),
                    Text(l.currencyFootnote, style: const TextStyle(color: Colors.white54, fontSize: 12)),
                  ],
                ]),
              ),
            ])),
            Positioned(
              top: 4,
              left: 4,
              child: IconButton(
                key: const Key('discovery-close'),
                tooltip: l.discoveryClose,
                icon: Icon(Icons.close, color: Colors.white.withValues(alpha: 0.75)),
                onPressed: () => Navigator.of(context).maybePop(),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// A specimen mount: the plate sits on paper with a soft shadow, like a print.
class _Mount extends StatelessWidget {
  const _Mount({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: paper,
          borderRadius: BorderRadius.circular(3),
          boxShadow: const [BoxShadow(color: Color(0x99000000), blurRadius: 28, offset: Offset(0, 14))],
        ),
        child: child,
      );
}

class _NotePaper extends StatelessWidget {
  const _NotePaper({required this.label, required this.note});
  final String label, note;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(18, 14, 18, 16),
        decoration: BoxDecoration(color: paper.withValues(alpha: 0.95), borderRadius: BorderRadius.circular(4)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, style: TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: 12, color: ink.withValues(alpha: 0.6))),
          const SizedBox(height: 4),
          Text(note, style: const TextStyle(fontFamily: 'Caveat', fontSize: 23, height: 1.25, color: ink)),
        ]),
      );
}

class _Tag extends StatelessWidget {
  const _Tag(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
        decoration: BoxDecoration(border: Border.all(color: Colors.white.withValues(alpha: 0.35)), borderRadius: BorderRadius.circular(20)),
        child: Text(text, style: TextStyle(color: Colors.white.withValues(alpha: 0.7), fontSize: 12)),
      );
}
