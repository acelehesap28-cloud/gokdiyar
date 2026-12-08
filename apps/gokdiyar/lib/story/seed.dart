/// FNV-1a 32-bit hash of a string (stable across platforms and runs).
int fnv1a32(String s) {
  var h = 0x811c9dc5;
  for (final c in s.codeUnits) {
    h ^= c;
    h = (h * 0x01000193) & 0xffffffff;
  }
  return h;
}

/// Small deterministic generator (xorshift32) seeded from a string such as
/// "<account code>|<camp-local date>|dawn": the same letter on every open.
class Rng {
  Rng(String seed) : _s = (fnv1a32(seed) | 1) & 0xffffffff;
  int _s;

  /// A value in [0, n).
  int next(int n) {
    var x = _s;
    x ^= (x << 13) & 0xffffffff;
    x ^= x >> 17;
    x ^= (x << 5) & 0xffffffff;
    _s = x & 0xffffffff;
    return _s % n;
  }
}
