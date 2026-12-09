import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:vector_math/vector_math.dart' show Vector3;

import '../quality/tier.dart';
import '../scene/sun.dart';
import 'sky_echo.dart';

typedef GlobeProgramLoader = Future<ui.FragmentProgram> Function();

Future<ui.FragmentProgram> _loadGlobeProgram() => ui.FragmentProgram.fromAsset('shaders/globe.frag');

/// Loads shaders/globe.frag; tests override it (no GPU there).
final globeProgramProvider = Provider<GlobeProgramLoader>((ref) => _loadGlobeProgram);

const globeAlbedoAsset = 'assets/world/globe_albedo.webp';
const globeHeightAsset = 'assets/world/globe_height.webp';

/// Mistcoast, the shared camp region on the planet (Ruling R5).
const mistcoastLat = 40.5, mistcoastLon = 29.0;

/// Camera distance in planet radii (perspective ray–sphere, as in globe.frag).
const globeCameraDistance = 3.2;

/// Planet disk radius as a share of the shorter side of the view.
const globeRadiusShare = 0.40;

/// One revolution every 90 s.
const globeSpinRadPerSecond = 2 * math.pi / 90;

/// Share of the physical pixels the globe shader renders (Ruling R6).
double globeRenderScale(QualityTier t) => switch (t) {
      QualityTier.low => 0.5,
      QualityTier.medium => 0.6,
      QualityTier.high => 0.8,
    };

double _rad(double deg) => deg * math.pi / 180;
double _deg(double rad) => rad * 180 / math.pi;

/// Unit vector in the planet frame of lib/scene/sun.dart: y = north pole,
/// lon 0 = +z, lon 90°E = +x.
Vector3 latLonToUnit(double lat, double lon) {
  final la = _rad(lat), lo = _rad(lon);
  return Vector3(math.cos(la) * math.sin(lo), math.sin(la), math.cos(la) * math.cos(lo));
}

/// Inverse of [latLonToUnit]; lon in (-180, 180].
({double lat, double lon}) unitToLatLon(Vector3 v) {
  final n = v.normalized();
  return (lat: _deg(math.asin(n.y.clamp(-1.0, 1.0))), lon: _deg(math.atan2(n.x, n.z)));
}

/// Where the sun stands overhead at [utc] (declination, subsolar longitude).
({double lat, double lon}) subsolar(DateTime utc) => (lat: sunDeclinationDeg(utc), lon: subsolarLongitudeDeg(utc));

/// Planet frame → view frame (x right, y up, z toward the viewer) for a globe
/// turned so that (lat = pitch, lon = yaw) faces the camera. Inverse of the
/// shader's `rotY(rotX(n, -pitch), yaw)`.
Vector3 planetToView(Vector3 p, double yaw, double pitch) {
  // Ry(-yaw)
  final cy = math.cos(-yaw), sy = math.sin(-yaw);
  final x1 = cy * p.x + sy * p.z, y1 = p.y, z1 = -sy * p.x + cy * p.z;
  // Rx(pitch)
  final cp = math.cos(pitch), sp = math.sin(pitch);
  return Vector3(x1, cp * y1 - sp * z1, sp * y1 + cp * z1);
}

/// Projects (lat, lon) onto the disk: x, y in disk radii from the centre
/// (y down, the silhouette at 1), and [facing] > 0 when the point is on the
/// visible side. Matches the perspective camera of globe.frag.
({double x, double y, double facing}) projectToDisk(double lat, double lon, double yaw, double pitch) {
  final v = planetToView(latLonToUnit(lat, lon), yaw, pitch);
  const d = globeCameraDistance;
  final k = math.sqrt(d * d - 1);
  final w = d - v.z;
  return (x: v.x / w * k, y: -v.y / w * k, facing: v.z - 1 / d);
}

/// Index of the `uLow` float in [globeUniforms] (and globe.frag).
const globeULowIndex = 11;

/// Every float uniform of shaders/globe.frag, in declaration order.
List<double> globeUniforms({
  required Size target,
  required double time,
  required double yaw,
  required double pitch,
  required DateTime utc,
  required List<SkyEcho> echoes,
  required QualityTier tier,
}) {
  final sun = sunDirection(utc.toUtc());
  final out = <double>[
    target.width, target.height, // 0-1 uSize
    time, // 2 uTime
    yaw, // 3 uYaw
    pitch, // 4 uPitch
    math.min(target.width, target.height) * globeRadiusShare, // 5 uRadius
    target.width / 2, target.height / 2, // 6-7 uCenter
    sun.x, sun.y, sun.z, // 8-10 uSun (planet frame)
    tier == QualityTier.low ? 1.0 : 0.0, // 11 uLow
  ];
  SkyEcho? mine;
  for (final e in echoes) {
    if (e.mine) {
      mine = e;
      break;
    }
  }
  final m = mine == null ? Vector3.zero() : latLonToUnit(mine.lat, mine.lon);
  out.addAll([mine == null ? 0.0 : 1.0, m.x, m.y, m.z]); // 12 uHasMine, 13-15 uMine
  for (var i = 0; i < maxEchoes; i++) {
    // 16.. uE0..uE15: unit vector + look code
    if (i < echoes.length) {
      final v = latLonToUnit(echoes[i].lat, echoes[i].lon);
      out.addAll([v.x, v.y, v.z, echoCode(echoes[i].type)]);
    } else {
      out.addAll(const [0.0, 0.0, 0.0, 0.0]);
    }
  }
  return out;
}

/// The planet: a ray-traced painted sphere with the real sun, a soft
/// terminator, night glow at Mistcoast, atmosphere, stars and sky echoes
/// (shaders/globe.frag). If the shader or its images fail, a still globe.
class GlobeView extends ConsumerStatefulWidget {
  const GlobeView({super.key, required this.yaw, required this.pitch, required this.utc, required this.echoes, required this.tier, this.mistcoastLabel});

  /// Longitude facing the camera, radians.
  final double yaw;

  /// Latitude facing the camera, radians.
  final double pitch;
  final DateTime utc;
  final List<SkyEcho> echoes;
  final QualityTier tier;

  /// Shown beside the Mistcoast marker.
  final String? mistcoastLabel;

  @override
  ConsumerState<GlobeView> createState() => _GlobeViewState();
}

class _GlobeViewState extends ConsumerState<GlobeView> with SingleTickerProviderStateMixin {
  late final Ticker _ticker;
  final _time = ValueNotifier<double>(0);
  Duration _lastFrame = Duration.zero;
  ui.FragmentShader? _shader;
  ui.Image? _albedo, _height;
  bool _failed = false;
  bool _still = false;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_tick);
    _load();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _still = MediaQuery.disableAnimationsOf(context);
    if (_still && _ticker.isActive) _ticker.stop();
    if (!_still && _shader != null && !_ticker.isActive) _ticker.start();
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
      final program = await ref.read(globeProgramProvider)();
      final albedo = await _decode(globeAlbedoAsset);
      final ui.Image height;
      try {
        height = await _decode(globeHeightAsset);
      } catch (_) {
        albedo.dispose();
        rethrow;
      }
      if (!mounted) {
        albedo.dispose();
        height.dispose();
        return;
      }
      setState(() {
        _shader = program.fragmentShader();
        _albedo = albedo;
        _height = height;
      });
      if (!_still) _ticker.start();
    } catch (e) {
      debugPrint('GlobeView: still globe instead of the shader: $e');
      if (mounted) setState(() => _failed = true);
    }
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
    _time.dispose();
    _shader?.dispose();
    _albedo?.dispose();
    _height?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final shader = _shader, albedo = _albedo, height = _height;
    return LayoutBuilder(builder: (context, c) {
      final size = Size(c.maxWidth, c.maxHeight);
      final Widget planet;
      if (shader != null && albedo != null && height != null && !_failed) {
        planet = RepaintBoundary(
          child: CustomPaint(
            key: const Key('globe-shader'),
            size: Size.infinite,
            painter: GlobePainter(
              shader: shader,
              albedo: albedo,
              height: height,
              time: _time,
              yaw: widget.yaw,
              pitch: widget.pitch,
              utc: widget.utc,
              echoes: widget.echoes,
              tier: widget.tier,
              pixelRatio: MediaQuery.devicePixelRatioOf(context),
            ),
          ),
        );
      } else {
        planet = CustomPaint(key: const Key('globe-still'), size: Size.infinite, painter: StillGlobePainter(utc: widget.utc, yaw: widget.yaw, pitch: widget.pitch));
      }
      final p = projectToDisk(mistcoastLat, mistcoastLon, widget.yaw, widget.pitch);
      final r = math.min(size.width, size.height) * globeRadiusShare;
      final at = Offset(size.width / 2 + p.x * r, size.height / 2 + p.y * r);
      // Fades out over the limb instead of popping.
      final shown = (p.facing / 0.12).clamp(0.0, 1.0);
      return Stack(fit: StackFit.expand, children: [
        planet,
        Positioned(
          left: at.dx - 7,
          top: at.dy - 7,
          child: IgnorePointer(
            child: Opacity(
              key: const Key('globe-mistcoast'),
              opacity: shown,
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                const _CampDot(),
                if (widget.mistcoastLabel != null)
                  Padding(
                    padding: const EdgeInsets.only(left: 6),
                    child: Text(
                      widget.mistcoastLabel!,
                      style: const TextStyle(
                        fontFamily: 'Fraunces',
                        fontStyle: FontStyle.italic,
                        fontSize: 13,
                        color: Color(0xFFF3EAD8),
                        shadows: [Shadow(blurRadius: 6, color: Colors.black)],
                      ),
                    ),
                  ),
              ]),
            ),
          ),
        ),
      ]);
    });
  }
}

class _CampDot extends StatelessWidget {
  const _CampDot();
  @override
  Widget build(BuildContext context) => Container(
        width: 14,
        height: 14,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: const Color(0xFFFFD58A),
          border: Border.all(color: const Color(0xFFF3EAD8), width: 1.5),
          boxShadow: const [BoxShadow(color: Color(0xAAFFC46B), blurRadius: 12, spreadRadius: 2)],
        ),
      );
}

class GlobePainter extends CustomPainter {
  GlobePainter({
    required this.shader,
    required this.albedo,
    required this.height,
    required this.time,
    required this.yaw,
    required this.pitch,
    required this.utc,
    required this.echoes,
    required this.tier,
    this.pixelRatio = 1,
  }) : super(repaint: time);
  final ui.FragmentShader shader;
  final ui.Image albedo, height;
  final ValueNotifier<double> time;
  final double yaw, pitch;
  final DateTime utc;
  final List<SkyEcho> echoes;
  final QualityTier tier;
  final double pixelRatio;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.isEmpty) return;
    final scale = globeRenderScale(tier);
    final w = math.max(1, (size.width * pixelRatio * scale).round()), h = math.max(1, (size.height * pixelRatio * scale).round());
    final u = globeUniforms(
      target: Size(w.toDouble(), h.toDouble()),
      time: time.value,
      yaw: yaw,
      pitch: pitch,
      utc: utc,
      echoes: echoes,
      tier: tier,
    );
    for (var i = 0; i < u.length; i++) {
      shader.setFloat(i, u[i]);
    }
    shader
      ..setImageSampler(0, albedo)
      ..setImageSampler(1, height);
    final rec = ui.PictureRecorder();
    Canvas(rec).drawRect(Rect.fromLTWH(0, 0, w.toDouble(), h.toDouble()), Paint()..shader = shader);
    final img = rec.endRecording().toImageSync(w, h);
    canvas.drawImageRect(img, Rect.fromLTWH(0, 0, w.toDouble(), h.toDouble()), Offset.zero & size, Paint()..filterQuality = FilterQuality.medium);
    img.dispose();
  }

  @override
  bool shouldRepaint(covariant GlobePainter old) =>
      old.shader != shader ||
      old.albedo != albedo ||
      old.height != height ||
      old.yaw != yaw ||
      old.pitch != pitch ||
      old.utc != utc ||
      old.echoes != echoes ||
      old.tier != tier ||
      old.pixelRatio != pixelRatio;
}

/// The still stand-in when the shader cannot run: a softly lit planet on a
/// quiet star field, lit from the real sun's side.
class StillGlobePainter extends CustomPainter {
  StillGlobePainter({required this.utc, required this.yaw, required this.pitch});
  final DateTime utc;
  final double yaw, pitch;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = const Color(0xFF05060F));
    final rnd = math.Random(7);
    final star = Paint()..color = const Color(0xFFE8E6FF);
    for (var i = 0; i < 140; i++) {
      final o = Offset(rnd.nextDouble() * size.width, rnd.nextDouble() * size.height);
      canvas.drawCircle(o, 0.4 + rnd.nextDouble() * 0.9, star..color = Color.fromRGBO(232, 230, 255, 0.25 + rnd.nextDouble() * 0.6));
    }
    final c = size.center(Offset.zero);
    final r = math.min(size.width, size.height) * globeRadiusShare;
    final s = planetToView(sunDirection(utc.toUtc()), yaw, pitch);
    final light = Alignment(s.x.clamp(-1.0, 1.0) * 0.6, -s.y.clamp(-1.0, 1.0) * 0.6);
    canvas.drawCircle(c, r * 1.05, Paint()..maskFilter = const MaskFilter.blur(BlurStyle.normal, 14)..color = const Color(0x553F6BD8));
    canvas.drawCircle(
      c,
      r,
      Paint()
        ..shader = RadialGradient(
          center: light,
          radius: 1.1,
          colors: const [Color(0xFF6E9CC0), Color(0xFF2B4F7A), Color(0xFF0E1630), Color(0xFF070914)],
          stops: const [0, 0.38, 0.72, 1],
        ).createShader(Rect.fromCircle(center: c, radius: r)),
    );
  }

  @override
  bool shouldRepaint(covariant StillGlobePainter old) => old.utc != utc || old.yaw != yaw || old.pitch != pitch;
}
