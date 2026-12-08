import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../notify/scheduler.dart';
import '../species/catalog.dart';
import 'account.dart';

import '../net/api.dart';
import '../net/queue.dart';

/// Set at start-up (bootstrap) or overridden in tests.
final apiProvider = Provider<Api>((ref) => throw UnimplementedError('apiProvider is set at start-up'));
final queueProvider = Provider<IntentQueue>((ref) => throw UnimplementedError('queueProvider is set at start-up'));

final prefsProvider = Provider<SharedPreferences>((ref) => throw UnimplementedError('prefsProvider is set at start-up'));

/// Turns crash reporting on or off (the player's own choice; off by default).
final crashReportsProvider = Provider<Future<void> Function(bool on)>((ref) => (bool on) async {});

const crashPrefKey = 'crash_reports';

/// Injectable clock (tests move time).
final clockProvider = Provider<DateTime Function()>((ref) => DateTime.now);

final schedulerProvider = Provider<NotificationScheduler>((ref) => NotificationScheduler());
final accountServicesProvider = Provider<AccountServices>((ref) => RealAccountServices(ref.read(apiProvider), ref.read(schedulerProvider)));

/// The bundled species catalog (assets/species/catalog.json). Screens treat a
/// missing or broken catalog as "no texts yet" and still render.
final speciesCatalogProvider = FutureProvider<SpeciesCatalog>((ref) => SpeciesCatalog.load(rootBundle), retry: (_, __) => null);

/// The signed-in Firebase uid (shown in Settings so the founder can put it in
/// ADMIN_UIDS). Null when Firebase is not ready. Auto-dispose: reopening
/// Settings after an account deletion shows the new anonymous uid.
final firebaseUidProvider = Provider.autoDispose<String?>((ref) {
  try {
    return FirebaseAuth.instance.currentUser?.uid;
  } catch (_) {
    return null;
  }
});
