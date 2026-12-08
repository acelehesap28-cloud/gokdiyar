import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:firebase_auth/firebase_auth.dart';

import '../net/api.dart';
import '../net/auth.dart';

/// Firebase ID token (anonymous account) and App Check token for every /v1 call.
/// Any Firebase failure becomes [ApiUnavailable], so the app shows the calm
/// offline state instead of crashing.
class FirebaseTokenSource implements TokenSource {
  @override
  Future<String> idToken({bool refresh = false}) async {
    try {
      final auth = FirebaseAuth.instance;
      final user = auth.currentUser ?? (await auth.signInAnonymously()).user;
      final t = await user?.getIdToken(refresh);
      if (t == null) throw const ApiUnavailable('no id token');
      return t;
    } on ApiUnavailable {
      rethrow;
    } catch (e) {
      throw ApiUnavailable('id token: $e');
    }
  }

  @override
  Future<String> appCheckToken({bool refresh = false}) async {
    try {
      final t = await FirebaseAppCheck.instance.getToken(refresh);
      if (t == null) throw const ApiUnavailable('no app check token');
      return t;
    } on ApiUnavailable {
      rethrow;
    } catch (e) {
      throw ApiUnavailable('app check: $e');
    }
  }
}
