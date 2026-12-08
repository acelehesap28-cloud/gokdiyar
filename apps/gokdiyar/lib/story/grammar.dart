import 'dart:ui';

import '../format/casing.dart';
import 'context.dart';
import 'seed.dart';
import 'tr_morph.dart';

class GrammarError implements Exception {
  GrammarError(this.message);
  final String message;
  @override
  String toString() => 'GrammarError: $message';
}

/// What fragments were used when (id → camp-local yyyy-mm-dd). Spec §3.7:
/// body fragments rest 60 days, openings and closings 30.
class Memory {
  Memory([Map<String, String>? used]) : lastUsed = {...?used};
  final Map<String, String> lastUsed;

  static int windowFor(String kind) => switch (kind) { 'frame' => 0, 'opening' || 'closing' => 30, _ => 60 };

  /// Fresh when never used, used today (re-rendering the same day is stable) or rested long enough.
  bool fresh(String id, String kind, String today) {
    final last = lastUsed[id];
    if (last == null || last == today) return true;
    return daysBetween(last, today) >= windowFor(kind);
  }

  void use(String id, String today) => lastUsed[id] = today;

  Map<String, String> toJson() => {...lastUsed};
  factory Memory.fromJson(Map<String, dynamic> j) => Memory({for (final e in j.entries) e.key: e.value as String});
}

/// Whole calendar days from [a] to [b] (yyyy-mm-dd), computed in UTC so DST never shortens a day.
int daysBetween(String a, String b) => _utcDate(b).difference(_utcDate(a)).inDays;

DateTime _utcDate(String d) => DateTime.parse('${d}T00:00:00Z');

class _Option {
  _Option(this.text, this.id, this.kind, this.need, this.forbid);
  final String text, id, kind;
  final Set<String> need, forbid;
  bool fits(Set<String> tags) => tags.containsAll(need) && !forbid.any(tags.contains);
}

/// Tracery-style rules with tag conditions (spec §3.7). `#rule#` expands a
/// rule, `{path}` / `{path|loc}` inserts a variable (case filters need a
/// [TrName]; English ignores them), `{n:3-5}` inserts a seeded number.
class Grammar {
  Grammar._(this.id, this.lang, this._rules);
  final String id;
  final String lang;
  final Map<String, List<_Option>> _rules;

  factory Grammar.fromJson(Map<String, dynamic> j) {
    final rules = <String, List<_Option>>{};
    for (final e in (j['rules'] as Map<String, dynamic>).entries) {
      rules[e.key] = [
        for (final o in e.value as List)
          () {
            final m = o as Map<String, dynamic>;
            final when = [for (final w in (m['when'] as List? ?? const [])) w as String];
            return _Option(
              m['text'] as String,
              m['id'] as String? ?? '${e.key}#${(e.value as List).indexOf(o)}',
              m['kind'] as String? ?? 'body',
              {for (final w in when) if (!w.startsWith('!')) w},
              {for (final w in when) if (w.startsWith('!')) w.substring(1)},
            );
          }(),
      ];
    }
    return Grammar._(j['id'] as String, j['lang'] as String, rules);
  }

  Iterable<String> get ruleNames => _rules.keys;
  Iterable<({String rule, String id, String text, String kind, Set<String> need, Set<String> forbid})> get options sync* {
    for (final e in _rules.entries) {
      for (final o in e.value) {
        yield (rule: e.key, id: o.id, text: o.text, kind: o.kind, need: o.need, forbid: o.forbid);
      }
    }
  }

  String expand(String rule, LetterContext ctx, Memory mem, Rng rng, String today, [int depth = 0]) {
    if (depth > 12) throw GrammarError('rule nesting too deep at $rule');
    final opts = _rules[rule];
    if (opts == null) throw GrammarError('unknown rule #$rule# in $id');
    final fitting = opts.where((o) => o.fits(ctx.tags)).toList();
    if (fitting.isEmpty) throw GrammarError('no option of #$rule# fits tags ${ctx.tags}');
    final fresh = fitting.where((o) => mem.fresh(o.id, o.kind, today)).toList();
    final _Option pick;
    if (fresh.isNotEmpty) {
      pick = fresh[rng.next(fresh.length)];
    } else {
      // Everything rested too little: take the one used longest ago.
      fitting.sort((a, b) => (mem.lastUsed[a.id] ?? '').compareTo(mem.lastUsed[b.id] ?? ''));
      pick = fitting.first;
    }
    mem.use(pick.id, today);
    return _fill(pick.text, ctx, mem, rng, today, depth);
  }

  static final _token = RegExp(r'#([a-z0-9_.]+)#|\{([^{}]+)\}');

  String _fill(String text, LetterContext ctx, Memory mem, Rng rng, String today, int depth) {
    return text.replaceAllMapped(_token, (m) {
      if (m.group(1) != null) return expand(m.group(1)!, ctx, mem, rng, today, depth + 1);
      final inner = m.group(2)!;
      final num = RegExp(r'^n:(\d+)-(\d+)$').firstMatch(inner);
      if (num != null) {
        final lo = int.parse(num.group(1)!), hi = int.parse(num.group(2)!);
        return '${lo + rng.next(hi - lo + 1)}';
      }
      final parts = inner.split('|');
      final value = ctx.lookup(parts[0]);
      if (value == null) throw GrammarError('unknown variable {${parts[0]}} in $id');
      return parts.length == 1 ? value.toString() : _filter(value, parts[1], parts[0]);
    });
  }

  String _filter(Object value, String f, String path) {
    if (f == 'upper') return trUpper(value.toString(), Locale(lang));
    final c = TrCase.values.where((x) => x.name == f).firstOrNull;
    if (c == null) throw GrammarError('unknown filter |$f in $id');
    if (value is! TrName) throw GrammarError('case filter |$f on {$path}, which is not a name');
    return lang == 'tr' ? trSuffixName(value, c) : value.text;
  }
}
