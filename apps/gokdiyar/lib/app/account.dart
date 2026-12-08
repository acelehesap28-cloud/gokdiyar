import 'package:firebase_auth/firebase_auth.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../net/api.dart';
import '../notify/scheduler.dart';

/// The outside services account deletion touches (Firebase, server, notifications).
abstract class AccountServices {
  Future<void> deleteServerAccount();
  Future<void> deleteFirebaseUser();
  Future<void> signOut();
  Future<void> cancelNotifications();
  Future<void> signInAnonymously();
}

class RealAccountServices implements AccountServices {
  RealAccountServices(this.api, this.notifications);
  final Api api;
  final NotificationScheduler notifications;
  @override
  Future<void> deleteServerAccount() => api.deleteAccount();
  @override
  Future<void> deleteFirebaseUser() async => FirebaseAuth.instance.currentUser?.delete();
  @override
  Future<void> signOut() => FirebaseAuth.instance.signOut();
  @override
  Future<void> cancelNotifications() => notifications.cancelAll();
  @override
  Future<void> signInAnonymously() async => FirebaseAuth.instance.signInAnonymously();
}

/// Deletes the account: the server first (the data that matters); if that is
/// unreachable nothing else happens. Then the Firebase user (an anonymous user
/// can't re-authenticate, so on any error we just sign out), local data and
/// notifications, and finally a fresh anonymous account so onboarding works.
Future<void> deleteAccountFlow(AccountServices s, SharedPreferences prefs) async {
  await s.deleteServerAccount();
  try {
    await s.deleteFirebaseUser();
  } catch (_) {
    try {
      await s.signOut();
    } catch (_) {}
  }
  await prefs.clear();
  try {
    await s.cancelNotifications();
  } catch (_) {}
  try {
    await s.signInAnonymously();
  } catch (_) {}
}
