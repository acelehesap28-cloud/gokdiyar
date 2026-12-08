import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../net/api.dart';
import '../net/queue.dart';

/// Set at start-up (bootstrap) or overridden in tests.
final apiProvider = Provider<Api>((ref) => throw UnimplementedError('apiProvider is set at start-up'));
final queueProvider = Provider<IntentQueue>((ref) => throw UnimplementedError('queueProvider is set at start-up'));

/// Injectable clock (tests move time).
final clockProvider = Provider<DateTime Function()>((ref) => DateTime.now);
