import 'dart:async';

import 'package:flutter/material.dart';

/// HH:mm clock that keeps itself current (checks every second, repaints on minute change).
class ClockText extends StatefulWidget {
  const ClockText({super.key, this.now = DateTime.now, this.style});
  final DateTime Function() now;
  final TextStyle? style;

  @override
  State<ClockText> createState() => _ClockTextState();
}

class _ClockTextState extends State<ClockText> {
  late String _text = _format(widget.now());
  Timer? _timer;

  static String _format(DateTime t) => '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      final next = _format(widget.now());
      if (next != _text && mounted) setState(() => _text = next);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Text(_text, style: widget.style);
}
