import 'package:flutter/material.dart';

import 'catalog.dart';

const paper = Color(0xFFF3EAD8);
const ink = Color(0xFF2A211A);
const paperEdge = Color(0xFFD9CDB6);

/// A species plate as a still picture (thumbnails, lists): the approved
/// painting, or a calm paper card with the habitat line while the species has
/// no approved plate (or the file is missing). Never throws on a missing asset.
class SpeciesPlate extends StatelessWidget {
  const SpeciesPlate({super.key, required this.info, this.thumb = false});
  final SpeciesInfo? info;

  /// The small 256×341 thumbnail instead of the full plate.
  final bool thumb;

  @override
  Widget build(BuildContext context) {
    final asset = thumb ? info?.thumbAsset : info?.plateAsset;
    final card = PaperPlate(habitat: info?.text(Localizations.localeOf(context)).habitat, small: thumb);
    if (asset == null) return card;
    return ClipRRect(
      borderRadius: BorderRadius.circular(4),
      child: Image.asset(asset, fit: BoxFit.cover, width: double.infinity, height: double.infinity, errorBuilder: (_, __, ___) => card),
    );
  }
}

/// The stand-in for a plate not painted (or approved) yet: a mounted sheet of
/// field paper with a soft wash and the habitat written on it.
class PaperPlate extends StatelessWidget {
  const PaperPlate({super.key, required this.habitat, this.small = false});
  final String? habitat;
  final bool small;
  @override
  Widget build(BuildContext context) => Container(
        key: const Key('species-placeholder'),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(4),
          border: Border.all(color: paperEdge),
          gradient: const RadialGradient(
            center: Alignment(-0.2, -0.35),
            radius: 1.1,
            colors: [Color(0xFFF8F1E3), paper, Color(0xFFE9DCC3)],
            stops: [0, 0.55, 1],
          ),
        ),
        padding: EdgeInsets.all(small ? 5 : 12),
        child: DecoratedBox(
          // The thin inner rule of a specimen mount.
          decoration: BoxDecoration(border: Border.all(color: paperEdge.withValues(alpha: 0.7), width: 0.8)),
          child: Center(
            child: habitat == null
                ? null
                : Padding(
                    padding: EdgeInsets.all(small ? 6 : 20),
                    child: Text(
                      habitat!,
                      textAlign: TextAlign.center,
                      style: TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: small ? 11 : 18, color: ink.withValues(alpha: 0.78), height: 1.3),
                    ),
                  ),
          ),
        ),
      );
}
