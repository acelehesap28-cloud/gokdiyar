import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../quality/tier.dart';
import 'scene_assets.dart';
import 'time_of_day.dart';

typedef ShaderLoader = Future<ui.FragmentProgram> Function();
typedef ImagesLoader = Future<SceneImages> Function();

Future<ui.FragmentProgram> defaultShaderLoader() => ui.FragmentProgram.fromAsset('shaders/scene.frag');

enum Weather { clear, fog, rain }

/** Share of the screen's physical pixels the shader renders (spec §4.1: 0.6–0.8). */
double renderScale(QualityTier t) => t == QualityTier.high ? 0.8 : 0.6;

/** Offscreen pixel size for a physical size and scale; at least 1×1. */
Size offscreenSize(Size physical, double scale) =>
    Size(math.max(1, (physical.width * scale).roundToDouble()), math.max(1, (physical.height * scale).roundToDouble()));

/// The living scene. Medium/High run the layered shader; Low (or any shader or
/// asset failure) shows the static painted variant for the current hour.
class SceneView extends StatefulWidget {
  const SceneView({
    super.key,
    required this.tier,
    this.loader = defaultShaderLoader,
    this.imagesLoader = SceneImages.load,
    this.hour,
    this.weather = Weather.clear,
    this.onReady,
    this.onFailed,
  });

  final QualityTier tier;
  final ShaderLoader loader;
  final ImagesLoader imagesLoader;
  final double? hour; // null = real local time
  final Weather weather;

  /// Called once the shader scene starts drawing (tier measurement starts here).
  final VoidCallback? onReady;

  /// Called when the shader or its images fail and the static scene is shown.
  final VoidCallback? onFailed;

  @override
  State<SceneView> createState() => _SceneViewState();
}

class _SceneViewState extends State<SceneView> with SingleTickerProviderStateMixin {
  ui.FragmentShader? _shader;
  SceneImages? _images;
  bool _failed = false;
  late final Ticker _ticker;
  final _t = ValueNotifier<double>(0);
  double _fog = 0, _rain = 0;
  Duration _last = Duration.zero;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_tick);
    if (widget.tier != QualityTier.low) _load();
  }

  @override
  void didUpdateWidget(SceneView old) {
    super.didUpdateWidget(old);
    // Medium and high share one render path: only leaving low needs a load.
    if (old.tier == QualityTier.low && widget.tier != QualityTier.low) {
      if (_shader == null && !_failed && !_loading) {
        _load();
      } else if (_shader != null && !_ticker.isActive) {
        _ticker.start();
      }
    }
    // On low the static picture is shown: stop asking for a frame every vsync.
    if (widget.tier == QualityTier.low && _ticker.isActive) _ticker.stop();
  }

  bool _loading = false;

  Future<void> _load() async {
    _loading = true;
    try {
      final program = await widget.loader();
      final images = await widget.imagesLoader();
      if (!mounted) {
        images.dispose();
        return;
      }
      setState(() {
        _shader = program.fragmentShader();
        _images = images;
      });
      if (widget.tier != QualityTier.low) _ticker.start();
      widget.onReady?.call();
    } catch (e, st) {
      debugPrint('SceneView: falling back to low tier: $e\n$st');
      if (mounted) setState(() => _failed = true);
      widget.onFailed?.call();
    } finally {
      _loading = false;
    }
  }

  void _tick(Duration elapsed) {
    if (elapsed < _last) _last = Duration.zero; // ticker restarted after a stop
    final dt = math.min((elapsed - _last).inMicroseconds / 1e6, 0.1);
    _last = elapsed;
    final k = 1 - math.exp(-dt * 2.5);
    _fog += ((widget.weather == Weather.fog ? 1.0 : 0.0) - _fog) * k;
    _rain += ((widget.weather == Weather.rain ? 1.0 : 0.0) - _rain) * k;
    _t.value = elapsed.inMicroseconds / 1e6;
  }

  double get _hour {
    if (widget.hour != null) return widget.hour!;
    final n = DateTime.now();
    return n.hour + n.minute / 60;
  }

  @override
  void dispose() {
    _ticker.dispose();
    _t.dispose();
    _shader?.dispose();
    _images?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final shader = _shader, images = _images;
    if (widget.tier == QualityTier.low || _failed || shader == null || images == null) {
      return LowTierScene(hour: _hour, rainy: widget.weather == Weather.rain);
    }
    return RepaintBoundary(
      child: CustomPaint(
        size: Size.infinite,
        painter: ScenePainter(
          shader: shader,
          images: images,
          time: _t,
          hour: () => _hour,
          fog: () => _fog,
          rain: () => _rain,
          pixelRatio: MediaQuery.devicePixelRatioOf(context),
          scale: renderScale(widget.tier),
        ),
      ),
    );
  }
}

/// Static fallback: the painted variant closest to the current hour.
class LowTierScene extends StatelessWidget {
  const LowTierScene({super.key, required this.hour, this.rainy = false});
  final double hour;
  final bool rainy;

  @override
  Widget build(BuildContext context) {
    final b = blendForHour(hour);
    final t = b.mix < 0.5 ? b.a : b.b;
    return Image.asset(rainy ? rainOrigAsset : origAsset(t), fit: BoxFit.cover, width: double.infinity, height: double.infinity);
  }
}

class ScenePainter extends CustomPainter {
  ScenePainter({
    required this.shader,
    required this.images,
    required this.time,
    required this.hour,
    required this.fog,
    required this.rain,
    this.pixelRatio = 1,
    this.scale = 1,
  }) : super(repaint: time);

  final ui.FragmentShader shader;
  final SceneImages images;
  final ValueNotifier<double> time;
  final double Function() hour;
  final double Function() fog;
  final double Function() rain;
  final double pixelRatio;
  final double scale;

  @override
  void paint(Canvas canvas, Size size) {
    // The shader runs on an offscreen image of scale × the physical pixels,
    // which is then stretched over the screen (cost falls with scale²).
    final target = offscreenSize(size * pixelRatio, scale);
    final t = time.value;
    final b = blendForHour(hour());
    final w = b.weights;
    // Uniform order matches shaders/scene.frag.
    shader
      ..setFloat(0, target.width)
      ..setFloat(1, target.height)
      ..setFloat(2, math.sin(t * 0.11) * 0.9)
      ..setFloat(3, math.sin(t * 0.07) * 0.5)
      ..setFloat(4, t)
      ..setFloat(5, b.mix)
      ..setFloat(6, fog())
      ..setFloat(7, rain())
      ..setFloat(8, w[0])
      ..setFloat(9, w[1])
      ..setFloat(10, w[2])
      ..setFloat(11, w[3])
      ..setImageSampler(0, images.clean[b.a]!)
      ..setImageSampler(1, images.orig[b.a]!)
      ..setImageSampler(2, images.clean[b.b]!)
      ..setImageSampler(3, images.orig[b.b]!)
      ..setImageSampler(4, images.rainClean)
      ..setImageSampler(5, images.rainOrig)
      ..setImageSampler(6, images.mask);
    final rec = ui.PictureRecorder();
    Canvas(rec).drawRect(Offset.zero & target, Paint()..shader = shader);
    final img = rec.endRecording().toImageSync(target.width.toInt(), target.height.toInt());
    canvas.drawImageRect(img, Offset.zero & target, Offset.zero & size, Paint()..filterQuality = FilterQuality.low);
    img.dispose(); // the recorded frame keeps its own reference
  }

  @override
  bool shouldRepaint(covariant ScenePainter old) =>
      old.shader != shader || old.images != images || old.scale != scale || old.pixelRatio != pixelRatio;
}
