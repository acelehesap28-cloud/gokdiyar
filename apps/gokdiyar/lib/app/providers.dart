import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../notify/scheduler.dart';
import 'account.dart';

import '../net/api.dart';
import '../net/queue.dart';

/// Set at start-up (bootstrap) or overridden in tests.
final apiProvider = Provider<Api>((ref) => throw UnimplementedError('apiProvider is set at start-up'));
final queueProvider = Provider<IntentQueue>((ref) => throw UnimplementedError('queueProvider is set at start-up'));

final prefsProvider = Provider<SharedPreferences>((ref) => throw UnimplementedError('prefsProvider is set at start-up'));

/// Turns crash reporting on; called once the privacy notice is accepted.
final crashReportsProvider = Provider<Future<void> Function()>((ref) => () async {});

/// Injectable clock (tests move time).
final clockProvider = Provider<DateTime Function()>((ref) => DateTime.now);

final schedulerProvider = Provider<NotificationScheduler>((ref) => NotificationScheduler());
final accountServicesProvider = Provider<AccountServices>((ref) => RealAccountServices(ref.read(apiProvider), ref.read(schedulerProvider)));
