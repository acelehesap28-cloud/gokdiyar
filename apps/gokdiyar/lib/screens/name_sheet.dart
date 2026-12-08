import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import '../species/naming.dart';
import '../species/plate_view.dart';
import '../story/tr_morph.dart';
import 'refusals.dart';

/// Opens the naming sheet over the current screen.
Future<void> showNameSheet(BuildContext context, String speciesId) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: paper,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(14))),
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
        child: NameSheet(speciesId: speciesId),
      ),
    );

enum _Phase { choosing, sending, done }

/// Naming for the first finder: a guided name (fixed genus + one of five
/// curated epithets, approved at once) or a name of their own (checked here,
/// then reviewed by the founder while everyone sees the placeholder name).
class NameSheet extends ConsumerStatefulWidget {
  const NameSheet({super.key, required this.speciesId});
  final String speciesId;
  @override
  ConsumerState<NameSheet> createState() => _NameSheetState();
}

class _NameSheetState extends ConsumerState<NameSheet> {
  bool _free = false;
  int _epithet = 0;
  final _text = TextEditingController();
  bool _terms = false;
  _Phase _phase = _Phase.choosing;
  String? _refusal;
  bool _catalogRetried = false;

  @override
  void initState() {
    super.initState();
    _text.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send(Map<String, dynamic> body) async {
    setState(() {
      _phase = _Phase.sending;
      _refusal = null;
    });
    await ref.read(gameProvider.notifier).act(body);
    if (!mounted) return;
    final refusal = ref.read(gameProvider).lastRefusal;
    setState(() {
      _refusal = refusal;
      _phase = refusal == null ? _Phase.done : _Phase.choosing;
    });
  }

  void _showRules(AppLocalizations l) => showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: paper,
          title: Text(l.nameRulesLink, style: const TextStyle(fontFamily: 'Fraunces', color: ink)),
          content: SingleChildScrollView(child: Text(l.nameRulesBody, style: const TextStyle(color: ink, height: 1.4))),
          actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: Text(l.nameRulesClose))],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final locale = Localizations.localeOf(context);
    final catalogState = ref.watch(speciesCatalogProvider);
    final catalog = catalogState.value;
    // A catalog that failed to load gets one more try while the sheet is open.
    if (catalogState.hasError && !catalogState.isLoading && !_catalogRetried) {
      _catalogRetried = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) ref.invalidate(speciesCatalogProvider);
      });
    }
    final info = catalog?.byId(widget.speciesId);
    final entry = ref.watch(gameProvider).state?.atlasEntry(widget.speciesId);

    Widget preview(String? name) {
      if (name == null || name.isEmpty) return const SizedBox(height: 86);
      final inSentence = locale.languageCode == 'tr' ? trSuffix(name, TrCase.loc) : name;
      return Container(
        key: const Key('name-preview'),
        width: double.infinity,
        margin: const EdgeInsets.only(top: 14),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.45), border: Border.all(color: paperEdge), borderRadius: BorderRadius.circular(4)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(name, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 24, color: ink)),
          const SizedBox(height: 6),
          Text(l.namePreviewLabel, style: TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: 12, color: ink.withValues(alpha: 0.6))),
          Text(l.namePreviewSentence(inSentence), style: const TextStyle(fontFamily: 'Caveat', fontSize: 21, color: ink, height: 1.2)),
        ]),
      );
    }

    final Widget body;
    if (_phase == _Phase.done) {
      final pending = entry?.nameState == 'pending_mine';
      final waiting = ref.watch(gameProvider).offline ||
          ref.read(gameProvider.notifier).queued((b) => b['type'] == 'name_species' && b['speciesId'] == widget.speciesId);
      final msg = waiting ? l.nameQueued : (pending ? l.namePending : l.nameApproved(entry?.name ?? ''));
      body = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const SizedBox(height: 12),
        Text(msg, key: const Key('name-result'), textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 19, height: 1.35, color: ink)),
        const SizedBox(height: 18),
        Center(child: FilledButton(onPressed: () => Navigator.of(context).maybePop(), child: Text(l.nameDone))),
      ]);
    } else {
      final guided = [for (var i = 0; i < (info?.epithets.length ?? 0); i++) guidedName(catalog!, info!, i)];
      final check = checkFreeName(_text.text);
      final freeName = tidyName(_text.text);
      final sending = _phase == _Phase.sending;
      final canSend = !sending &&
          (_free ? (check == FreeName.ok && _terms) : (_epithet < guided.length && guided[_epithet] != null));
      final hint = _text.text.trim().isEmpty
          ? null
          : switch (check) { FreeName.invalid => l.errNameInvalid, FreeName.blocked => l.nameBlockedHint, FreeName.ok => null };
      body = Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SegmentedButton<bool>(
          segments: [
            ButtonSegment(value: false, label: Text(l.nameTabGuided, key: const Key('tab-guided'))),
            ButtonSegment(value: true, label: Text(l.nameTabFree, key: const Key('tab-free'))),
          ],
          selected: {_free},
          showSelectedIcon: false,
          style: SegmentedButton.styleFrom(foregroundColor: ink, selectedForegroundColor: paper, selectedBackgroundColor: ink),
          onSelectionChanged: sending ? null : (v) => setState(() => _free = v.first),
        ),
        const SizedBox(height: 14),
        if (!_free) ...[
          Text(l.nameGuidedHelp, style: TextStyle(color: ink.withValues(alpha: 0.75))),
          if (guided.isEmpty && !catalogState.isLoading)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: Text(l.nameCatalogMissing, key: const Key('name-catalog-missing'), style: const TextStyle(color: ink)),
            ),
          const SizedBox(height: 10),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (var i = 0; i < guided.length; i++)
              ChoiceChip(
                key: Key('epithet-$i'),
                label: Text(info!.epithets[i], style: const TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic)),
                selected: _epithet == i,
                selectedColor: const Color(0xFFE2D3B5),
                backgroundColor: paper,
                side: const BorderSide(color: paperEdge),
                labelStyle: const TextStyle(color: ink),
                showCheckmark: false,
                onSelected: sending ? null : (_) => setState(() => _epithet = i),
              ),
          ]),
          preview(_epithet < guided.length ? guided[_epithet] : null),
          const SizedBox(height: 8),
          Text(l.nameGuidedNote, style: TextStyle(fontSize: 12, color: ink.withValues(alpha: 0.6))),
        ] else ...[
          TextField(
            key: const Key('name-free-field'),
            controller: _text,
            enabled: !sending,
            maxLength: maxNameLen,
            textCapitalization: TextCapitalization.words,
            autocorrect: false,
            enableSuggestions: false,
            style: const TextStyle(fontFamily: 'Fraunces', fontSize: 20, color: ink),
            decoration: InputDecoration(
              labelText: l.nameFreeLabel,
              helperText: l.nameFreeHint,
              errorText: hint,
              labelStyle: TextStyle(color: ink.withValues(alpha: 0.7)),
              enabledBorder: const UnderlineInputBorder(borderSide: BorderSide(color: paperEdge)),
              focusedBorder: const UnderlineInputBorder(borderSide: BorderSide(color: ink)),
            ),
          ),
          if (check == FreeName.ok) preview(nameTitle(freeName)),
          const SizedBox(height: 8),
          Text(l.nameFreeNote, style: TextStyle(fontSize: 12, color: ink.withValues(alpha: 0.65))),
          Row(children: [
            Checkbox(
              key: const Key('name-terms'),
              value: _terms,
              activeColor: ink,
              onChanged: sending ? null : (v) => setState(() => _terms = v ?? false),
            ),
            Expanded(child: Text(l.nameTerms, style: const TextStyle(color: ink))),
          ]),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(key: const Key('name-rules'), onPressed: () => _showRules(l), child: Text(l.nameRulesLink, style: const TextStyle(color: ink, decoration: TextDecoration.underline))),
          ),
        ],
        if (_refusal != null)
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Text(refusalText(l, _refusal!), key: const Key('name-refusal'), style: const TextStyle(color: Color(0xFF8A3B1F))),
          ),
        const SizedBox(height: 14),
        FilledButton(
          key: const Key('name-submit'),
          style: FilledButton.styleFrom(backgroundColor: ink, foregroundColor: paper, padding: const EdgeInsets.symmetric(vertical: 14)),
          onPressed: canSend
              ? () => _send({
                    'type': 'name_species',
                    'speciesId': widget.speciesId,
                    if (_free) 'free': {'text': freeName, 'acceptTerms': true} else 'guided': {'epithet': _epithet},
                  })
              : null,
          child: sending
              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: paper))
              : Text(l.nameSubmit, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 17)),
        ),
      ]);
    }

    return SafeArea(
      key: const Key('name-sheet'),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(22, 18, 22, 22),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Center(
            child: Container(width: 36, height: 4, decoration: BoxDecoration(color: paperEdge, borderRadius: BorderRadius.circular(2))),
          ),
          const SizedBox(height: 14),
          Text(l.nameSheetTitle, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 22, color: ink)),
          const SizedBox(height: 14),
          body,
        ]),
      ),
    );
  }
}
