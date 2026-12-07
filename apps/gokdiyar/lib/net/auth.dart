/// Where the two tokens every /v1 call needs come from (Firebase in the app, a fake in tests).
abstract class TokenSource {
  Future<String> idToken({bool refresh = false});
  Future<String> appCheckToken({bool refresh = false});
}
