import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import '../model/sync.dart';
import '../story/archive.dart';
import '../story/campfire.dart';
import '../story/library.dart';
import '../story/letter_context.dart';
import '../story/seed.dart';
import 'camp.dart' show grantsText;

final libraryProvider = FutureProvider<LetterLibrary>((ref) => LetterLibrary.load());
final archiveProvider = Provider<LetterArchive>((ref) => LetterArchive(ref.read(prefsProvider)));

String _lang(Locale l) => l.languageCode == 'tr' ? 'tr' : 'en';
String _seed(SyncState s, String day, String kind) => '${s.player.accountCode ?? 'guest'}|$day|$kind';

/// Selin's Dawn letter for [day] (written once, then read from the archive).
Future<ArchivedLetter> dawnLetter(SyncState s, LetterLibrary lib, LetterArchive a, Locale l, String day) => a.getOrRender(
      day,
      'dawn',
      (mem) => lib.grammar('selin', 'dawn', _lang(l)).expand('root', dawnContext(s, l, daysAway: a.daysAway(day)), mem, Rng(_seed(s, day, 'dawn')), day),
    );

/// Tonight's Kamp Ateşi, stored as JSON so it reads the same later.
Future<Map<String, dynamic>> campfireFor(SyncState s, LetterLibrary lib, LetterArchive a, Locale l, String day) async {
  final stored = await a.getOrRender(day, 'campfire', (mem) {
    final r = buildCampfire(
      s,
      selinEvening: lib.grammar('selin', 'evening', _lang(l)),
      lin: lib.grammar('lin', 'campfire', _lang(l)),
      locale: l,
      memory: mem,
      seed: _seed(s, day, 'campfire'),
      today: day,
      daysAway: a.daysAway(day),
    );
    return jsonEncode({
      'sky': [for (final x in r.sky) {'type': x.type, 'hours': x.hours}],
      'gathered': [for (final g in r.gathered) {'asset': g.asset, 'amount': g.amount}],
      'selin': r.selin,
      'lin': r.lin,
      'tomorrow': r.tomorrow,
    });
  });
  return jsonDecode(stored.text) as Map<String, dynamic>;
}

String weatherName(AppLocalizations l, String type) => switch (type) {
      'fog' => l.weatherFog,
      'rain' => l.weatherRain,
      'clear_night' => l.weatherClearNight,
      'heat' => l.weatherHeat,
      'frost' => l.weatherFrost,
      'wind' => l.weatherWind,
      'none' => l.weatherNone,
      _ => l.weatherUnknown,
    };

/// The two story cards on the camp screen.
class LetterCards extends ConsumerWidget {
  const LetterCards({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(gameProvider).state;
    final lib = ref.watch(libraryProvider).asData?.value;
    final campDay = s?.draw.day;
    if (s == null || lib == null || campDay == null) return const SizedBox.shrink();
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context);
    final archive = ref.watch(archiveProvider);
    final now = campClock(ref.read(clockProvider)(), s.player.campUtcOffsetMin);
    final day = dawnDayToShow(now, campDay);
    // Yesterday's letter exists only if it was written then; otherwise wait for 08:00.
    final canWrite = day == campDay;
    final hasLetter = canWrite || archive.find(day, 'dawn') != null;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (hasLetter)
        _StoryCard(
          key: const Key('letter-card'),
          title: l.letterFromSelin,
          badge: !archive.isRead(day, 'dawn'),
          onTap: () async {
            final letter = await dawnLetter(s, lib, archive, locale, day);
            await archive.markRead(day, 'dawn');
            if (context.mounted) {
              await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => LetterScreen(text: letter.text)));
            }
            if (context.mounted) ref.invalidate(archiveProvider);
          },
        ),
      if (campfireOpen(now, campDay))
        _StoryCard(
          key: const Key('campfire-card'),
          title: l.campfireTitle,
          badge: !archive.isRead(campDay, 'campfire'),
          onTap: () async {
            final recap = await campfireFor(s, lib, archive, locale, campDay);
            await archive.markRead(campDay, 'campfire');
            if (context.mounted) {
              await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => CampfireScreen(recap: recap)));
            }
            if (context.mounted) ref.invalidate(archiveProvider);
          },
        ),
    ]);
  }
}

class _StoryCard extends StatelessWidget {
  const _StoryCard({super.key, required this.title, required this.badge, required this.onTap});
  final String title;
  final bool badge;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Card(
        color: const Color(0xFFF3EAD8).withValues(alpha: 0.92),
        margin: const EdgeInsets.only(top: 10),
        child: ListTile(
          onTap: onTap,
          leading: const Icon(Icons.mail_outline, color: Color(0xFF3B2F25)),
          title: Text(title, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 18, color: Color(0xFF2A211A))),
          trailing: badge ? const Icon(Icons.circle, size: 10, color: Color(0xFFB4532A)) : null,
        ),
      );
}

const _paper = Color(0xFFF3EAD8);
const _ink = Color(0xFF2A211A);

class LetterScreen extends StatelessWidget {
  const LetterScreen({super.key, required this.text});
  final String text;
  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: _paper,
        appBar: AppBar(backgroundColor: _paper, foregroundColor: _ink, elevation: 0, actions: [
          IconButton(
            icon: const Icon(Icons.inventory_2_outlined),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const LettersArchiveScreen())),
          ),
        ]),
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 8, 24, 32),
            child: Text(text, style: const TextStyle(fontFamily: 'Caveat', fontSize: 25, height: 1.35, color: _ink)),
          ),
        ),
      );
}

class CampfireScreen extends StatelessWidget {
  const CampfireScreen({super.key, required this.recap});
  final Map<String, dynamic> recap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final sky = [for (final x in recap['sky'] as List) (type: (x as Map)['type'] as String, hours: x['hours'] as int)];
    final gathered = [for (final g in recap['gathered'] as List) Grant((g as Map)['asset'] as String, g['amount'] as int)];
    Widget section(String title, Widget child) => Padding(
          padding: const EdgeInsets.only(bottom: 18),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 18, color: Color(0xFFFFD58A))),
            const SizedBox(height: 4),
            child,
          ]),
        );
    const body = TextStyle(color: Colors.white, height: 1.4);
    return Scaffold(
      backgroundColor: const Color(0xFF1B130E),
      appBar: AppBar(backgroundColor: const Color(0xFF1B130E), foregroundColor: Colors.white, title: Text(l.campfireTitle)),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        section(
          l.campfireSkyTitle,
          Text(sky.isEmpty ? l.weatherNone : sky.map((x) => l.skyHours(x.hours, weatherName(l, x.type))).join(' · '), style: body),
        ),
        section(l.campfireGatheredTitle, Text(gathered.isEmpty ? l.campfireNothing : grantsText(context, gathered), style: body)),
        section(l.campfireFromSelin, Text(recap['selin'] as String, style: const TextStyle(fontFamily: 'Caveat', fontSize: 22, color: Colors.white))),
        section(l.campfireTomorrowTitle, Text(weatherName(l, recap['tomorrow'] as String), style: body)),
        section(l.campfireFromLin, Text(recap['lin'] as String, style: const TextStyle(fontFamily: 'Caveat', fontSize: 22, color: Colors.white))),
      ]),
    );
  }
}

class LettersArchiveScreen extends ConsumerWidget {
  const LettersArchiveScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final letters = ref.watch(archiveProvider).all().where((x) => x.kind == 'dawn').toList();
    return Scaffold(
      backgroundColor: _paper,
      appBar: AppBar(backgroundColor: _paper, foregroundColor: _ink, title: Text(l.letterArchive)),
      body: ListView(children: [
        for (final x in letters)
          ListTile(
            title: Text(x.day, style: const TextStyle(color: _ink)),
            subtitle: Text(x.text.split('\n').first, style: const TextStyle(color: _ink)),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => LetterScreen(text: x.text))),
          ),
      ]),
    );
  }
}
