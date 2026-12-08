/// Variables and tags a letter is written from. Variables are nested maps
/// addressed by dotted paths ("city.name"); tags gate grammar options.
class LetterContext {
  const LetterContext({required this.vars, required this.tags});
  final Map<String, Object> vars;
  final Set<String> tags;

  /// The value at a dotted [path], or null when absent.
  Object? lookup(String path) {
    Object? cur = vars;
    for (final part in path.split('.')) {
      if (cur is Map && cur.containsKey(part)) {
        cur = cur[part];
      } else {
        return null;
      }
    }
    return cur;
  }
}
