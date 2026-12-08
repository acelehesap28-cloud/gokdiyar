import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/providers.dart';
import 'catalog.dart';

const _paper = Color(0xFFF2EBDD);
const _ink = Color(0xFF4A4238);

/// A species plate: the approved painting, or a calm paper card with the
/// habitat line while the species has no approved plate (or the file is
/// missing). Never throws on a missing asset.
class SpeciesPlate extends StatelessWidget {
  const SpeciesPlate({super.key, required this.info, this.thumb = false});
  final SpeciesInfo? info;

  /// The small 256×341 thumbnail instead of the full plate.
  final bool thumb;

  @override
  Widget build(BuildContext context) {
    final asset = thumb ? info?.thumbAsset : info?.plateAsset;
    final paper = _PaperCard(habitat: info?.text(Localizations.localeOf(context)).habitat, small: thumb);
    if (asset == null) return paper;
    return ClipRRect(
      borderRadius: BorderRadius.circular(6),
      child: Image.asset(asset, fit: BoxFit.cover, errorBuilder: (_, __, ___) => paper),
    );
  }
}

class _PaperCard extends StatelessWidget {
  const _PaperCard({required this.habitat, required this.small});
  final String? habitat;
  final bool small;
  @override
  Widget build(BuildContext context) => Container(
        key: const Key('species-placeholder'),
        decoration: BoxDecoration(
          color: _paper,
          borderRadius: BorderRadius.circular(6),
          border: Border.all(color: const Color(0xFFD9CDB6)),
        ),
        padding: EdgeInsets.all(small ? 8 : 24),
        alignment: Alignment.center,
        child: habitat == null
            ? null
            : Text(
                habitat!,
                textAlign: TextAlign.center,
                style: TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: small ? 12 : 18, color: _ink, height: 1.3),
              ),
      );
}

/// The plate of one species with its field note. Task 11 replaces the still
/// image with the living plate.
class PlatePage extends ConsumerWidget {
  const PlatePage({super.key, required this.speciesId, required this.name});
  final String speciesId;
  final String name;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final info = ref.watch(speciesCatalogProvider).value?.byId(speciesId);
    final text = info?.text(Localizations.localeOf(context));
    return Scaffold(
      backgroundColor: _paper,
      appBar: AppBar(backgroundColor: _paper, foregroundColor: _ink, title: Text(name, style: const TextStyle(fontFamily: 'Fraunces'))),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          AspectRatio(aspectRatio: 3 / 4, child: SpeciesPlate(info: info)),
          if (text != null) ...[
            const SizedBox(height: 16),
            Text(text.habitat, style: const TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: 16, color: _ink)),
            const SizedBox(height: 8),
            Text(text.note, style: const TextStyle(fontFamily: 'Caveat', fontSize: 22, color: _ink, height: 1.25)),
          ],
        ]),
      ),
    );
  }
}
