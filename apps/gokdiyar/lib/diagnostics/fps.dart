/// Frame rate from consecutive vsync-start timestamps (microseconds).
/// Frame *latency* (totalSpan) is not the frame rate: a 5 ms frame on a 60 Hz
/// display still runs at 60 fps.
double fpsFromVsyncStarts(List<int> stampsUs) {
  if (stampsUs.length < 2) return 0;
  final spanUs = stampsUs.last - stampsUs.first;
  if (spanUs <= 0) return 0;
  return (stampsUs.length - 1) * 1e6 / spanUs;
}
