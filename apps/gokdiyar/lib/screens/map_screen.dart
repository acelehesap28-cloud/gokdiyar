import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/game_controller.dart';
import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import '../model/sync.dart';
import '../quality/tier.dart';
import '../species/catalog.dart';
import '../species/plate_view.dart';
import '../world/hex.dart';
import '../world/map_data.dart';
import 'species_page.dart';

typedef MapProgramLoader = Future<ui.FragmentProgram> Function();

Future<ui.FragmentProgram> _loadMapProgram() => ui.FragmentProgram.fromAsset('shaders/map.frag');

/// Loads shaders/map.frag; tests override it (no GPU there).
final mapProgramProvider = Provider<MapProgramLoader>((ref) => _loadMapProgram);

const mapArtAsset = 'assets/world/mistcoast.webp';
const mistAsset = 'assets/world/mist.webp';

/// Side of the revealed-tiles mask the mist shader reads.
const revealMaskPx = 128;

/// The mist is soft: it never renders finer than this, whatever the zoom.
const _mistMaxPx = 640.0;

const _sea = Color(0xFF22384F);
const _ember = Color(0xFFFFC46B);

/// Mist render share of the physical pixels (as the living scene).
double mapMistScale(QualityTier t) => t == QualityTier.high ? 0.8 : 0.6;

/// The revealed hexes, white on black, softened (the shader's mask).
ui.Image buildRevealMask(MapData m, Set<int> revealed, {int px = revealMaskPx}) {
  final k = px / m.layout.size;
  final rec = ui.PictureRecorder();
  final c = Canvas(rec);
  c.drawRect(Rect.fromLTWH(0, 0, px.toDouble(), px.toDouble()), Paint()..color = const Color(0xFF000000));
  c.drawPath(
    revealedPath(m, revealed, k: k, grow: 1.04),
    Paint()
      ..color = const Color(0xFFFFFFFF)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2),
  );
  return rec.endRecording().toImageSync(px, px);
}

/// One path covering every revealed hex (scaled by [k]).
Path revealedPath(MapData m, Set<int> revealed, {double k = 1, double grow = 1}) {
  final p = Path();
  for (final id in revealed) {
    final t = m.tiles[id];
    p.addPolygon(hexCorners(hexCenter(t.q, t.r, m.layout) * k, m.layout.hexPx * k * grow), true);
  }
  return p;
}

/// The Mistcoast camp map: the painted map under drifting mist; each find
/// lifts the mist from its tile and the tiles around it and leaves its plate
/// there. Tap the camp to go back to the living scene, a plate to open it.
class MapScreen extends ConsumerStatefulWidget {
  const MapScreen({super.key, this.tier = QualityTier.medium});
  final QualityTier tier;

  @override
  ConsumerState<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends ConsumerState<MapScreen> with TickerProviderStateMixin {
  late final AnimationController _glow;
  late final Ticker _ticker;
  final _time = ValueNotifier<double>(0);
  Duration _lastFrame = Duration.zero;
  TransformationController? _tc;
  ui.FragmentShader? _shader;
  bool _shaderFailed = false;
  ui.Image? _mask;
  String? _maskKey;
  ui.Image? _mistImage;
  bool _mistImageAsked = false;
  bool _still = false;

  @override
  void initState() {
    super.initState();
    _glow = AnimationController(vsync: this, duration: const Duration(seconds: 4), value: 0.5);
    _ticker = createTicker(_tick);
    if (widget.tier != QualityTier.low) _loadShader();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _still = MediaQuery.disableAnimationsOf(context);
    if (_still) {
      _glow
        ..stop()
        ..value = 0.5;
      if (_ticker.isActive) _ticker.stop();
    } else {
      if (!_glow.isAnimating) _glow.repeat(reverse: true);
      if (_shader != null && !_ticker.isActive) _ticker.start();
    }
  }

  Future<void> _loadShader() async {
    try {
      final program = await ref.read(mapProgramProvider)();
      if (!mounted) return;
      setState(() => _shader = program.fragmentShader());
      if (!_still) _ticker.start();
    } catch (e) {
      debugPrint('MapScreen: still mist instead of the shader: $e');
      if (mounted) setState(() => _shaderFailed = true);
    }
  }

  Future<void> _loadMistImage() async {
    _mistImageAsked = true;
    try {
      final data = await rootBundle.load(mistAsset);
      final codec = await ui.instantiateImageCodec(data.buffer.asUint8List());
      final frame = await codec.getNextFrame();
      codec.dispose();
      if (!mounted) {
        frame.image.dispose();
        return;
      }
      setState(() => _mistImage = frame.image);
    } catch (e) {
      debugPrint('MapScreen: no mist image, plain veil: $e');
    }
  }

  void _tick(Duration elapsed) {
    // ~30 frames a second is plenty for mist this slow.
    if (elapsed - _lastFrame < const Duration(milliseconds: 33) && elapsed >= _lastFrame) return;
    _lastFrame = elapsed;
    _time.value = elapsed.inMicroseconds / 1e6;
  }

  @override
  void dispose() {
    _ticker.dispose();
    _glow.dispose();
    _time.dispose();
    _tc?.dispose();
    _shader?.dispose();
    _mask?.dispose();
    _mistImage?.dispose();
    super.dispose();
  }

  ui.Image _maskFor(MapData m, Set<int> revealed) {
    final key = (revealed.toList()..sort()).join(',');
    if (_mask == null || _maskKey != key) {
      _mask?.dispose();
      _mask = buildRevealMask(m, revealed);
      _maskKey = key;
    }
    return _mask!;
  }

  void _tap(Offset art, MapData m, Map<int, MapFind> finds) {
    final id = tileAt(art, m);
    if (id == null) return;
    if (id == MapData.campTile) {
      Navigator.of(context).maybePop();
      return;
    }
    final f = finds[id];
    if (f != null) {
      Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => SpeciesPage(speciesId: f.speciesId)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final s = ref.watch(gameProvider).state;
    final data = ref.watch(mapDataProvider).value;
    final catalog = ref.watch(speciesCatalogProvider).value;
    return Scaffold(
      backgroundColor: _sea,
      extendBodyBehindAppBar: true,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        foregroundColor: paper,
        elevation: 0,
        scrolledUnderElevation: 0,
        title: Text(l.mapTitle, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 24, shadows: [Shadow(blurRadius: 8, color: Colors.black54)])),
      ),
      body: data == null ? const SizedBox.expand() : _map(context, l, data, s, catalog),
    );
  }

  Widget _map(BuildContext context, AppLocalizations l, MapData data, SyncState? s, SpeciesCatalog? catalog) {
    final finds = <int, MapFind>{
      for (final f in s?.map.finds ?? const <MapFind>[])
        if (f.tile >= 0 && f.tile < data.tiles.length && f.tile != MapData.campTile) f.tile: f,
    };
    final revealed = data.revealedSet(finds.keys);
    final weather = s?.weather.current;
    final useShader = widget.tier != QualityTier.low && _shader != null && !_shaderFailed;
    if (!useShader && (widget.tier == QualityTier.low || _shaderFailed) && !_mistImageAsked) _loadMistImage();

    return LayoutBuilder(builder: (context, c) {
      final w = c.maxWidth, h = c.maxHeight;
      final side = math.max(w, h);
      final k = side / data.layout.size;
      final inner = hexInnerRadius(data.layout) * k;
      // Created once, centred on the camp, before the viewer listens to it.
      _tc ??= TransformationController(Matrix4.translationValues(-(side - w) / 2, -(side - h) / 2, 0));

      Offset at(int id) {
        final t = data.tiles[id];
        return hexCenter(t.q, t.r, data.layout) * k;
      }

      final Widget mist = useShader
          ? CustomPaint(
              key: const Key('map-mist-shader'),
              size: Size.square(side),
              painter: MistPainter(
                shader: _shader!,
                mask: _maskFor(data, revealed),
                time: _time,
                fog: weather == 'fog' ? 1 : 0,
                rain: weather == 'rain' ? 1 : 0,
                night: weather == 'clear_night' ? 1 : 0,
                pixelRatio: MediaQuery.devicePixelRatioOf(context),
                scale: mapMistScale(widget.tier),
              ),
            )
          : CustomPaint(
              key: const Key('map-mist-still'),
              size: Size.square(side),
              painter: StillMistPainter(map: data, revealed: revealed, image: _mistImage, k: k),
            );

      final camp = at(MapData.campTile);
      return Stack(fit: StackFit.expand, children: [
        InteractiveViewer(
          transformationController: _tc,
          constrained: false,
          minScale: 1,
          maxScale: 3,
          boundaryMargin: EdgeInsets.zero,
          child: SizedBox.square(
            dimension: side,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTapUp: (d) => _tap(d.localPosition / k, data, finds),
              child: Stack(children: [
                Positioned.fill(
                  child: Image.asset(
                    mapArtAsset,
                    fit: BoxFit.fill,
                    filterQuality: FilterQuality.medium,
                    errorBuilder: (_, __, ___) => const ColoredBox(color: _sea),
                  ),
                ),
                Positioned.fill(child: IgnorePointer(child: CustomPaint(painter: InkOutlinePainter(map: data, revealed: revealed, k: k)))),
                Positioned.fill(child: IgnorePointer(child: RepaintBoundary(child: mist))),
                for (final id in revealed)
                  Positioned(
                    key: Key('map-tile-$id'),
                    left: at(id).dx - inner,
                    top: at(id).dy - inner,
                    width: inner * 2,
                    height: inner * 2,
                    child: IgnorePointer(
                      child: Semantics(
                        label: id == MapData.campTile ? l.mapCampHint : (finds[id] == null ? null : s?.atlasEntry(finds[id]!.speciesId)?.name),
                        child: const SizedBox.expand(),
                      ),
                    ),
                  ),
                for (final f in finds.values)
                  Positioned(
                    key: Key('map-find-${f.tile}'),
                    left: at(f.tile).dx - inner * 0.8,
                    top: at(f.tile).dy - inner * 0.8,
                    width: inner * 1.6,
                    height: inner * 1.6,
                    child: IgnorePointer(child: _PlateMarker(info: catalog?.byId(f.speciesId))),
                  ),
                Positioned(
                  key: const Key('map-camp'),
                  left: camp.dx - inner * 1.5,
                  top: camp.dy - inner * 1.5,
                  width: inner * 3,
                  height: inner * 3,
                  child: IgnorePointer(child: _CampMarker(glow: _glow)),
                ),
              ]),
            ),
          ),
        ),
        Positioned(
          left: 24,
          right: 24,
          bottom: 20,
          child: SafeArea(
            top: false,
            child: IgnorePointer(
              child: Center(
                child: DecoratedBox(
                  decoration: BoxDecoration(color: paper.withValues(alpha: 0.86), borderRadius: BorderRadius.circular(16)),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    child: Text(l.mapCampHint, textAlign: TextAlign.center, style: const TextStyle(fontFamily: 'Fraunces', fontStyle: FontStyle.italic, fontSize: 14, color: ink)),
                  ),
                ),
              ),
            ),
          ),
        ),
      ]);
    });
  }
}

/// A find's plate thumbnail in a paper ring; a calm leaf when the species has
/// no approved plate (or the file is missing).
class _PlateMarker extends StatelessWidget {
  const _PlateMarker({required this.info});
  final SpeciesInfo? info;
  @override
  Widget build(BuildContext context) {
    const leaf = ColoredBox(color: paper, child: Center(child: Icon(Icons.eco_outlined, color: ink, size: 18)));
    final thumb = info?.thumbAsset;
    return DecoratedBox(
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: paper, width: 2),
        boxShadow: const [BoxShadow(color: Color(0x66000000), blurRadius: 8, offset: Offset(0, 2))],
      ),
      child: ClipOval(
        child: thumb == null
            ? leaf
            : Image.asset(thumb, fit: BoxFit.cover, width: double.infinity, height: double.infinity, errorBuilder: (_, __, ___) => leaf),
      ),
    );
  }
}

/// The camp: a warm ember whose glow breathes on a 4 s cycle.
class _CampMarker extends StatelessWidget {
  const _CampMarker({required this.glow});
  final Animation<double> glow;
  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: glow,
        builder: (context, child) {
          final v = Curves.easeInOut.transform(glow.value);
          return Stack(alignment: Alignment.center, children: [
            Opacity(
              opacity: 0.35 + 0.4 * v,
              child: Transform.scale(
                scale: 0.85 + 0.15 * v,
                child: const DecoratedBox(
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(colors: [Color(0xCCFFD58A), Color(0x55FFB45A), Color(0x00FFB45A)], stops: [0, 0.45, 1]),
                  ),
                  child: SizedBox.expand(),
                ),
              ),
            ),
            child!,
          ]);
        },
        child: FractionallySizedBox(
          widthFactor: 0.22,
          heightFactor: 0.22,
          child: DecoratedBox(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: _ember,
              border: Border.all(color: paper, width: 1.5),
              boxShadow: const [BoxShadow(color: Color(0xAAFFC46B), blurRadius: 10, spreadRadius: 1)],
            ),
          ),
        ),
      );
}

/// Soft ink outlines around the revealed tiles, like a surveyor's pen.
class InkOutlinePainter extends CustomPainter {
  InkOutlinePainter({required this.map, required this.revealed, required this.k});
  final MapData map;
  final Set<int> revealed;
  final double k;

  @override
  void paint(Canvas canvas, Size size) {
    final pen = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = math.max(0.8, 1.5 * k)
      ..strokeJoin = StrokeJoin.round
      ..color = ink.withValues(alpha: 0.42)
      ..maskFilter = MaskFilter.blur(BlurStyle.normal, math.max(0.4, 0.7 * k));
    final light = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = math.max(0.6, 1.0 * k)
      ..color = paper.withValues(alpha: 0.22);
    for (final id in revealed) {
      final t = map.tiles[id];
      final c = hexCenter(t.q, t.r, map.layout) * k;
      canvas.drawPath(Path()..addPolygon(hexCorners(c, map.layout.hexPx * k * 0.97), true), pen);
      canvas.drawPath(Path()..addPolygon(hexCorners(c, map.layout.hexPx * k * 0.90), true), light);
    }
  }

  @override
  bool shouldRepaint(covariant InkOutlinePainter old) => old.map != map || old.k != k || !_sameSet(old.revealed, revealed);
}

bool _sameSet(Set<int> a, Set<int> b) => a.length == b.length && a.containsAll(b);

/// Low tier (and shader failure): the painted mist image, still, over every
/// tile not reached yet, with soft edges where the ground is revealed.
class StillMistPainter extends CustomPainter {
  StillMistPainter({required this.map, required this.revealed, required this.image, required this.k});
  final MapData map;
  final Set<int> revealed;
  final ui.Image? image;
  final double k;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    canvas.saveLayer(rect, Paint());
    final img = image;
    if (img != null) {
      final s = (size.width / 2) / img.width;
      canvas.drawRect(
        rect,
        Paint()..shader = ui.ImageShader(img, TileMode.repeated, TileMode.repeated, Matrix4.diagonal3Values(s, s, 1).storage, filterQuality: FilterQuality.medium),
      );
    } else {
      canvas.drawRect(rect, Paint()..color = const Color(0xEACAC8DC));
    }
    canvas.drawPath(
      revealedPath(map, revealed, k: k, grow: 1.02),
      Paint()
        ..blendMode = BlendMode.dstOut
        ..maskFilter = MaskFilter.blur(BlurStyle.normal, math.max(1, hexInnerRadius(map.layout) * k * 0.22)),
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant StillMistPainter old) => old.image != image || old.k != k || old.map != map || !_sameSet(old.revealed, revealed);
}

/// The living mist (shaders/map.frag), rendered small and stretched: mist is soft.
class MistPainter extends CustomPainter {
  MistPainter({
    required this.shader,
    required this.mask,
    required this.time,
    required this.fog,
    required this.rain,
    required this.night,
    this.pixelRatio = 1,
    this.scale = 0.6,
  }) : super(repaint: time);
  final ui.FragmentShader shader;
  final ui.Image mask;
  final ValueNotifier<double> time;
  final double fog, rain, night;
  final double pixelRatio, scale;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.isEmpty) return;
    final px = math.max(1, math.min(_mistMaxPx, size.width * pixelRatio * scale).round());
    // Uniform order matches shaders/map.frag.
    shader
      ..setFloat(0, px.toDouble())
      ..setFloat(1, px.toDouble())
      ..setFloat(2, time.value)
      ..setFloat(3, fog)
      ..setFloat(4, rain)
      ..setFloat(5, night)
      ..setImageSampler(0, mask);
    final rec = ui.PictureRecorder();
    Canvas(rec).drawRect(Rect.fromLTWH(0, 0, px.toDouble(), px.toDouble()), Paint()..shader = shader);
    final img = rec.endRecording().toImageSync(px, px);
    canvas.drawImageRect(img, Rect.fromLTWH(0, 0, px.toDouble(), px.toDouble()), Offset.zero & size, Paint()..filterQuality = FilterQuality.medium);
    img.dispose();
  }

  @override
  bool shouldRepaint(covariant MistPainter old) =>
      old.shader != shader || old.mask != mask || old.fog != fog || old.rain != rain || old.night != night || old.pixelRatio != pixelRatio || old.scale != scale;
}
