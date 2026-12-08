import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/app/account.dart';
import 'package:gokdiyar/net/api.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeServices implements AccountServices {
  FakeServices({this.firebaseThrows = false});
  final bool firebaseThrows;
  final log = <String>[];
  @override
  Future<void> deleteServerAccount() async => log.add('server');
  @override
  Future<void> deleteFirebaseUser() async {
    log.add('firebase');
    if (firebaseThrows) throw Exception('requires-recent-login');
  }

  @override
  Future<void> signOut() async => log.add('signOut');
  @override
  Future<void> cancelNotifications() async => log.add('notifications');
  @override
  Future<void> signInAnonymously() async => log.add('signIn');
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({'privacy_notice_accepted': 1, 'notify_dawn': true}));

  test('delete flow: server, then Firebase, then local data, then a fresh anonymous account', () async {
    final s = FakeServices();
    final prefs = await SharedPreferences.getInstance();
    await deleteAccountFlow(s, prefs);
    expect(s.log, ['server', 'firebase', 'notifications', 'signIn']);
    expect(prefs.getKeys(), isEmpty);
  });

  test('delete continues when Firebase delete throws', () async {
    final s = FakeServices(firebaseThrows: true);
    final prefs = await SharedPreferences.getInstance();
    await deleteAccountFlow(s, prefs);
    expect(s.log, ['server', 'firebase', 'signOut', 'notifications', 'signIn']);
    expect(prefs.getKeys(), isEmpty);
  });

  test('server unreachable: nothing local is touched', () async {
    final prefs = await SharedPreferences.getInstance();
    final s = _Offline();
    await expectLater(deleteAccountFlow(s, prefs), throwsA(isA<ApiUnavailable>()));
    expect(prefs.getBool('notify_dawn'), isTrue);
    expect(s.log, ['server']);
  });
}

class _Offline extends FakeServices {
  @override
  Future<void> deleteServerAccount() async {
    log.add('server');
    throw const ApiUnavailable('offline');
  }
}
