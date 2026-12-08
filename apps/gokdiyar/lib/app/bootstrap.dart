import 'dart:ui';

import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_crashlytics/firebase_crashlytics.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../net/api.dart';
import '../net/queue.dart';
import 'firebase_tokens.dart';
import 'providers.dart';

/// Build-time settings (CI passes them with --dart-define).
const apiBase = String.fromEnvironment('API_BASE', defaultValue: 'https://gokdiyar-api.berkecansuskun1998.workers.dev');
const appCheckDebugToken = String.fromEnvironment('APPCHECK_DEBUG_TOKEN');

/// Starts Firebase (anonymous account, App Check, crash reporting handlers) and
/// returns the provider overrides for the data layer. Never throws: if Firebase
/// fails the app still opens and shows the offline state.
Future<List<Override>> bootstrap() async {
  final prefs = await SharedPreferences.getInstance();
  try {
    await Firebase.initializeApp();
    await FirebaseAppCheck.instance.activate(
      providerAndroid: appCheckDebugToken.isNotEmpty
          ? const AndroidDebugProvider(debugToken: appCheckDebugToken)
          : const AndroidPlayIntegrityProvider(),
    );
    // Crash reports are collected only after the privacy notice is accepted
    // (the manifest switches collection off by default); handlers can be set now.
    FlutterError.onError = FirebaseCrashlytics.instance.recordFlutterFatalError;
    PlatformDispatcher.instance.onError = (error, stack) {
      FirebaseCrashlytics.instance.recordError(error, stack, fatal: true);
      return true;
    };
    if (FirebaseAuth.instance.currentUser == null) await FirebaseAuth.instance.signInAnonymously();
  } catch (e) {
    debugPrint('bootstrap: Firebase unavailable: $e');
  }
  final api = Api(Uri.parse(apiBase), FirebaseTokenSource(), http.Client());
  return [
    apiProvider.overrideWithValue(api),
    queueProvider.overrideWithValue(IntentQueue(prefs, api)),
    prefsProvider.overrideWithValue(prefs),
    crashReportsProvider.overrideWithValue(setCrashReports),
  ];
}

/// Crash reporting follows the player's choice; turning it off also drops unsent reports.
Future<void> setCrashReports(bool on) async {
  try {
    await FirebaseCrashlytics.instance.setCrashlyticsCollectionEnabled(on);
    if (!on) await FirebaseCrashlytics.instance.deleteUnsentReports();
  } catch (_) {}
}
