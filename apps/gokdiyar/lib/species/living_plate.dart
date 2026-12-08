import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'catalog.dart';
import 'plate_view.dart';

typedef PlateProgramLoader = Future<ui.FragmentProgram> Function();

Future<ui.FragmentProgram> _loadPlateProgram() => ui.FragmentProgram.fromAsset('shaders/plate.frag');

/// Loads shaders/plate.frag; tests override it (no GPU there).
final plateProgramProvider = Provider<PlateProgramLoader>((ref) => _loadPlateProgram);

/// The plate develops out of the fog over this long, with no flash.
const plateRevealDuration = Duration(milliseconds: 2400);
const fogSilver = Color(0xFFA9A7C6);

/// The approved painting, alive: slow background parallax, breathing glow,
/// drifting light-dust and a breathing vignette (shaders/plate.frag).
/// With animations disabled the plate is still (developed, time frozen).
/// If the shader or the mask cannot load, the plain image is shown; if the
/// image itself is missing, [fallback].
class LivingPlate extends ConsumerStatefulWidget {
  const LivingPlate({super.key, required this.plateAsset, required this.maskAsset, this.reveal = false, this.fallback});
  final String plateAsset;
  final String maskAsset;

  /// Develop the plate out of the fog once it is ready.
  final bool reveal;
  final Widget? fallback;

  @override
  ConsumerState<LivingPlate> createState() => _LivingPlateState();
}

class _LivingPlateState extends ConsumerState<LivingPlate> with TickerProviderStateMixin {
  late final AnimationController _reveal;
  late final Ticker _ticker;
  final _time = ValueNotifier<double>(0);
  Duration _lastFrame = Duration.zero;
  ui.FragmentShader? _shader;
  ui.Image? _plate, _mask;
  bool _failed = false;
  bool _ready = false;
  bool _still = false;

  @override
  void initState() {
    super.initState();
    _reveal = AnimationController(vsync: this, duration: plateRevealDuration, value: widget.reveal ? 0 : 1);
    _ticker = createTicker(_tick);
    _load();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _still = MediaQuery.disableAnimationsOf(context);
    if (_still) {
      _reveal.value = 1;
      if (_ticker.isActive) _ticker.stop();
    } else if (_ready && _shader != null && !_ticker.isActive) {
      _ticker.start();
    }
  }

  static Future<ui.Image> _decode(String asset) async {
    final data = await rootBundle.load(asset);
    final codec = await ui.instantiateImageCodec(data.buffer.asUint8List());
    final frame = await codec.getNextFrame();
    codec.dispose();
    return frame.image;
  }

  Future<void> _load() async {
    try {
      final program = await ref.read(plateProgramProvider)();
      // One at a time, so a decoded plate is freed when the mask then fails.
      final plate = await _decode(widget.plateAsset);
      final ui.Image mask;
      try {
        mask = await _decode(widget.maskAsset);
      } catch (_) {
        plate.dispose();
        rethrow;
      }
      if (!mounted) {
        plate.dispose();
        mask.dispose();
        return;
      }
      setState(() {
        _shader = program.fragmentShader();
        _plate = plate;
        _mask = mask;
      });
    } catch (e) {
      debugPrint('LivingPlate: still image instead of the shader: $e');
      if (!mounted) return;
      setState(() => _failed = true);
    }
    _ready = true;
    if (_still) {
      _reveal.value = 1;
      return;
    }
    if (widget.reveal) _reveal.forward();
    if (_shader != null) _ticker.start();
  }

  void _tick(Duration elapsed) {
    // ~30 frames a second is plenty for motions this slow.
    if (elapsed - _lastFrame < const Duration(milliseconds: 33) && elapsed >= _lastFrame) return;
    _lastFrame = elapsed;
    _time.value = elapsed.inMicroseconds / 1e6;
  }

  @override
  void dispose() {
    _ticker.dispose();
    _reveal.dispose();
    _time.dispose();
    _shader?.dispose();
    _plate?.dispose();
    _mask?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final shader = _shader, plate = _plate, mask = _mask;
    if (shader != null && plate != null && mask != null && !_failed) {
      return RepaintBoundary(
        child: CustomPaint(
          key: const Key('plate-shader'),
          size: Size.infinite,
          painter: PlatePainter(
            shader: shader,
            plate: plate,
            mask: mask,
            time: _time,
            reveal: _reveal,
            pixelRatio: MediaQuery.devicePixelRatioOf(context),
          ),
        ),
      );
    }
    if (!_failed && widget.reveal && !_still) return const ColoredBox(color: fogSilver); // loading: still all fog
    return FogVeil(
      key: const Key('plate-image-fallback'),
      reveal: _reveal,
      child: Image.asset(
        widget.plateAsset,
        fit: BoxFit.cover,
        width: double.infinity,
        height: double.infinity,
        errorBuilder: (_, __, ___) => widget.fallback ?? const ColoredBox(color: fogSilver),
      ),
    );
  }
}

/// The still stand-in for the shader's reveal: a Fog Silver veil that lifts.
class FogVeil extends StatelessWidget {
  const FogVeil({super.key, required this.reveal, required this.child});
  final Animation<double> reveal;
  final Widget child;
  @override
  Widget build(BuildContext context) => Stack(fit: StackFit.expand, children: [
        child,
        IgnorePointer(
          child: FadeTransition(
            opacity: ReverseAnimation(CurvedAnimation(parent: reveal, curve: Curves.easeInOut)),
            child: const ColoredBox(color: fogSilver),
          ),
        ),
      ]);
}

class PlatePainter extends CustomPainter {
  PlatePainter({required this.shader, required this.plate, required this.mask, required this.time, required this.reveal, this.pixelRatio = 1})
      : super(repaint: Listenable.merge([time, reveal]));
  final ui.FragmentShader shader;
  final ui.Image plate, mask;
  final ValueNotifier<double> time;
  final Animation<double> reveal;
  final double pixelRatio;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.isEmpty) return;
    // Render no finer than the painting itself (768 px wide), then stretch.
    final scale = math.max(0.25, math.min(pixelRatio, plate.width / size.width));
    final w = math.max(1, (size.width * scale).round()), h = math.max(1, (size.height * scale).round());
    // Uniform order matches shaders/plate.frag.
    shader
      ..setFloat(0, w.toDouble())
      ..setFloat(1, h.toDouble())
      ..setFloat(2, time.value)
      ..setFloat(3, Curves.easeInOut.transform(reveal.value.clamp(0.0, 1.0)))
      ..setFloat(4, scale)
      ..setImageSampler(0, plate)
      ..setImageSampler(1, mask);
    final rec = ui.PictureRecorder();
    Canvas(rec).drawRect(Rect.fromLTWH(0, 0, w.toDouble(), h.toDouble()), Paint()..shader = shader);
    final img = rec.endRecording().toImageSync(w, h);
    canvas.drawImageRect(img, Rect.fromLTWH(0, 0, w.toDouble(), h.toDouble()), Offset.zero & size, Paint()..filterQuality = FilterQuality.medium);
    img.dispose();
  }

  @override
  bool shouldRepaint(covariant PlatePainter old) => old.shader != shader || old.plate != plate || old.mask != mask || old.pixelRatio != pixelRatio;
}

/// A species' art: the living plate when it has an approved one, otherwise a
/// calm paper card with the habitat line (it too lifts out of the fog).
class SpeciesArt extends StatelessWidget {
  const SpeciesArt({super.key, required this.info, this.reveal = false});
  final SpeciesInfo? info;
  final bool reveal;

  @override
  Widget build(BuildContext context) {
    final paper = PaperPlate(habitat: info?.text(Localizations.localeOf(context)).habitat);
    final plate = info?.plateAsset, mask = info?.maskAsset;
    if (plate == null || mask == null) return reveal ? _PaperReveal(child: paper) : paper;
    return ClipRRect(
      borderRadius: BorderRadius.circular(4),
      child: LivingPlate(plateAsset: plate, maskAsset: mask, reveal: reveal, fallback: paper),
    );
  }
}

class _PaperReveal extends StatelessWidget {
  const _PaperReveal({required this.child});
  final Widget child;
  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return child;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: plateRevealDuration,
      curve: Curves.easeInOut,
      child: child,
      builder: (context, v, child) => Stack(fit: StackFit.expand, children: [
        child!,
        IgnorePointer(child: Opacity(opacity: 1 - v, child: const ColoredBox(color: fogSilver))),
      ]),
    );
  }
}
