import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import '../model/mod.dart';
import '../net/api.dart';
import '../species/plate_view.dart';
import 'refusals.dart';

String modReasonText(AppLocalizations l, String r) => switch (r) {
      'ok' => l.modReasonOk,
      'profanity' => l.modReasonProfanity,
      'real_person' => l.modReasonRealPerson,
      'brand' => l.modReasonBrand,
      'politics_religion' => l.modReasonPoliticsReligion,
      'sexual' => l.modReasonSexual,
      'drugs_gambling' => l.modReasonDrugsGambling,
      'impersonation' => l.modReasonImpersonation,
      'unsuitable' => l.modReasonUnsuitable,
      _ => r,
    };

/// The founder's moderation queue (POST /v1/mod/queue) with reasoned
/// decisions (POST /v1/mod/decide). Reachable only when sync says
/// `moderator`; the server refuses everyone else (FORBIDDEN) anyway.
/// Player text is shown as data only.
class ModScreen extends ConsumerStatefulWidget {
  const ModScreen({super.key});
  @override
  ConsumerState<ModScreen> createState() => _ModScreenState();
}

class _ModScreenState extends ConsumerState<ModScreen> {
  ModQueue? _queue;
  String? _note;
  bool _busy = false;
  final _reasons = <String, String>{};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  Future<void> _load() async {
    final l = AppLocalizations.of(context);
    setState(() => _busy = true);
    try {
      final q = await ref.read(apiProvider).modQueue();
      if (mounted) setState(() => _queue = q);
    } on ActRefused catch (r) {
      if (mounted) setState(() => _note = refusalText(l, r.code));
    } on ApiUnavailable {
      if (mounted) setState(() => _note = l.errServer);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _decide(Map<String, dynamic> d) async {
    final l = AppLocalizations.of(context);
    setState(() {
      _busy = true;
      _note = null;
    });
    try {
      final out = await ref.read(apiProvider).modDecide(d);
      if (out is ActRefused && mounted) setState(() => _note = refusalText(l, out.code));
    } on ApiUnavailable {
      if (mounted) setState(() => _note = l.errServer);
    }
    if (!mounted) return;
    setState(() => _busy = false);
    await _load();
    // Approved or rejected names change the Atlas.
    if (mounted) ref.read(gameProvider.notifier).refresh(force: true);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final moderator = ref.watch(gameProvider).state?.moderator ?? false;
    final catalog = ref.watch(speciesCatalogProvider).value;
    final q = _queue;
    final muted = ink.withValues(alpha: 0.6);
    String status(String s) => switch (s) { 'pending' => l.modStatusPending, 'hidden' => l.modStatusHidden, 'approved' => l.modStatusApproved, _ => s };
    String habitat(String id) => catalog?.byId(id)?.text(Localizations.localeOf(context)).habitat ?? id;

    Widget nameCard(ModName n) {
      final reason = _reasons[n.nameId] ?? 'ok';
      return Card(
        key: Key('mod-name-${n.nameId}'),
        color: const Color(0xFFFBF6EC),
        margin: const EdgeInsets.only(top: 10),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            // Player text: rendered as plain data, never interpreted.
            Text(n.text, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 20, color: ink)),
            const SizedBox(height: 4),
            Text('${n.speciesId} · ${habitat(n.speciesId)}', style: TextStyle(fontSize: 12, color: muted)),
            Text('${n.kind == 'guided' ? l.modKindGuided : l.modKindFree} · ${status(n.status)} · ${l.modReports(n.reports)}', style: TextStyle(fontSize: 12, color: muted)),
            const SizedBox(height: 8),
            Row(children: [
              Text('${l.modReason}: ', style: const TextStyle(color: ink)),
              Expanded(
                child: DropdownButton<String>(
                  key: Key('mod-reason-${n.nameId}'),
                  isExpanded: true,
                  value: reason,
                  dropdownColor: paper,
                  style: const TextStyle(color: ink),
                  items: [for (final r in modReasons) DropdownMenuItem(value: r, child: Text(modReasonText(l, r)))],
                  onChanged: _busy ? null : (v) => setState(() => _reasons[n.nameId] = v ?? 'ok'),
                ),
              ),
            ]),
            Row(children: [
              FilledButton(
                key: Key('mod-approve-${n.nameId}'),
                onPressed: _busy ? null : () => _decide({'nameId': n.nameId, 'decision': 'approve', 'reason': reason}),
                child: Text(l.modApprove),
              ),
              const SizedBox(width: 10),
              // A rejection needs a reason other than "fine".
              OutlinedButton(
                key: Key('mod-reject-${n.nameId}'),
                onPressed: _busy || reason == 'ok' ? null : () => _decide({'nameId': n.nameId, 'decision': 'reject', 'reason': reason}),
                child: Text(l.modReject),
              ),
            ]),
          ]),
        ),
      );
    }

    Widget plateCard(ModPlate p) => Card(
          color: const Color(0xFFFBF6EC),
          margin: const EdgeInsets.only(top: 10),
          child: ListTile(
            title: Text(habitat(p.speciesId), style: const TextStyle(color: ink)),
            subtitle: Text('${p.speciesId} · ${l.modReports(p.reports)}', style: TextStyle(color: muted)),
            trailing: OutlinedButton(
              key: Key('mod-dismiss-${p.speciesId}'),
              onPressed: _busy ? null : () => _decide({'speciesId': p.speciesId, 'decision': 'dismiss', 'reason': 'ok'}),
              child: Text(l.modDismiss),
            ),
          ),
        );

    return Scaffold(
      backgroundColor: paper,
      appBar: AppBar(
        backgroundColor: paper,
        foregroundColor: ink,
        title: Text(l.modTitle, style: const TextStyle(fontFamily: 'Fraunces')),
        actions: [IconButton(tooltip: l.modReload, icon: const Icon(Icons.refresh), onPressed: _busy || !moderator ? null : _load)],
      ),
      body: !moderator
          ? Center(child: Padding(padding: const EdgeInsets.all(24), child: Text(l.errForbidden, style: const TextStyle(color: ink))))
          : ListView(padding: const EdgeInsets.fromLTRB(16, 0, 16, 32), children: [
              Text(l.modDataNote, style: TextStyle(fontSize: 12, fontStyle: FontStyle.italic, color: muted)),
              if (_note != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_note!, style: const TextStyle(color: Color(0xFF8A3B1F)))),
              if (q == null && _busy) const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
              if (q != null && q.isEmpty) Padding(padding: const EdgeInsets.only(top: 24), child: Text(l.modEmpty, style: const TextStyle(color: ink))),
              if (q != null && q.names.isNotEmpty) ...[
                const SizedBox(height: 16),
                Text(l.modNames, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 18, color: ink)),
                for (final n in q.names) nameCard(n),
              ],
              if (q != null && q.plates.isNotEmpty) ...[
                const SizedBox(height: 20),
                Text(l.modPlates, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 18, color: ink)),
                for (final p in q.plates) plateCard(p),
              ],
            ]),
    );
  }
}
