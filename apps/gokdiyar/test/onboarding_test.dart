import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:gokdiyar/app/providers.dart';
import 'package:gokdiyar/l10n/app_localizations.dart';
import 'package:gokdiyar/net/api.dart';
import 'package:gokdiyar/net/auth.dart';
import 'package:gokdiyar/net/queue.dart';
import 'package:gokdiyar/app/account.dart';
import 'package:gokdiyar/screens/onboarding.dart';
import 'package:gokdiyar/screens/settings.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeTokens implements TokenSource {
  @override
  Future<String> idToken({bool refresh = false}) async => 'id';
  @override
  Future<String> appCheckToken({bool refresh = false}) async => 'ac';
}

class FakeServices implements AccountServices {
  @override
  Future<void> deleteServerAccount() async {}
  @override
  Future<void> deleteFirebaseUser() async {}
  @override
  Future<void> signOut() async {}
  @override
  Future<void> cancelNotifications() async {}
  @override
  Future<void> signInAnonymously() async {}
}

class Harness {
  final acts = <Map<String, dynamic>>[];
  String? city;
  final crash = <bool>[];
  bool down = false;
  late final http.Client client = MockClient((r) async {
    if (down) throw const SocketException('offline');
    if (r.url.path == '/v1/act') {
      final b = jsonDecode(r.body) as Map<String, dynamic>;
      acts.add(b);
      if (b['type'] == 'set_city') city = b['city'] as String;
      return http.Response(jsonEncode({'player': {'city': city}, 'claimed': []}), 200);
    }
    final j = jsonDecode(File('test/fixtures/sync_new.json').readAsStringSync()) as Map<String, dynamic>;
    (j['player'] as Map<String, dynamic>)['city'] = city;
    return http.Response.bytes(utf8.encode(jsonEncode(j)), 200);
  });

  Future<Widget> app(SharedPreferences prefs, {Locale locale = const Locale('tr'), Widget child = const Text('CAMP'), String? uid}) async {
    final api = Api(Uri.parse('https://api.test'), FakeTokens(), client);
    return ProviderScope(
      overrides: [
        apiProvider.overrideWithValue(api),
        queueProvider.overrideWithValue(IntentQueue(prefs, api)),
        prefsProvider.overrideWithValue(prefs),
        crashReportsProvider.overrideWithValue((bool on) async => crash.add(on)),
        accountServicesProvider.overrideWithValue(FakeServices()),
        firebaseUidProvider.overrideWithValue(uid),
      ],
      child: MaterialApp(
        locale: locale,
        localizationsDelegates: const [AppLocalizations.delegate, GlobalMaterialLocalizations.delegate, GlobalWidgetsLocalizations.delegate, GlobalCupertinoLocalizations.delegate],
        supportedLocales: AppLocalizations.supportedLocales,
        home: OnboardingGate(child: child),
      ),
    );
  }
}

Future<SharedPreferences> freshPrefs([Map<String, Object> v = const {}]) async {
  SharedPreferences.setMockInitialValues(v);
  return SharedPreferences.getInstance();
}

void main() {
  testWidgets('notice shown once per version; crash reports stay off unless the box is ticked', (t) async {
    final h = Harness();
    final prefs = await freshPrefs();
    await t.pumpWidget(await h.app(prefs));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('privacy-accept')), findsOneWidget);
    expect(h.crash.where((c) => c), isEmpty);
    await t.tap(find.byKey(const Key('privacy-accept')));
    await t.pumpAndSettle();
    expect(h.crash.where((c) => c), isEmpty, reason: 'accepting the notice alone must not enable crash reports');
    expect(prefs.getInt('privacy_notice_accepted'), privacyNoticeVersion);
    // A new start with the same storage does not show the notice again.
    await t.pumpWidget(await Harness().app(prefs));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('privacy-accept')), findsNothing);
  });

  testWidgets('ticking the crash-report box enables them', (t) async {
    final h = Harness();
    final prefs = await freshPrefs();
    await t.pumpWidget(await h.app(prefs));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('crash-optin')));
    await t.pump();
    await t.tap(find.byKey(const Key('privacy-accept')));
    await t.pumpAndSettle();
    expect(h.crash.last, isTrue);
  });

  testWidgets('first sync offline shows a calm message and a retry, not an endless spinner', (t) async {
    final h = Harness()..down = true;
    final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion});
    await t.pumpWidget(await h.app(prefs));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('gate-retry')), findsOneWidget);
    h.down = false;
    await t.tap(find.byKey(const Key('gate-retry')));
    await t.pumpAndSettle();
    expect(find.text('İstanbul'), findsOneWidget);
  });

  testWidgets('after deleting the account the notice comes back and crash reports turn off', (t) async {
    final h = Harness()..city = 'ist';
    final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion, 'crash_reports': true});
    await t.pumpWidget(await h.app(prefs, child: const SettingsScreen()));
    await t.pumpAndSettle();
    await t.ensureVisible(find.byKey(const Key('delete-account')));
    await t.tap(find.byKey(const Key('delete-account')));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('delete-yes')));
    await t.pumpAndSettle();
    expect(find.byKey(const Key('privacy-accept')), findsOneWidget);
    expect(h.crash.last, isFalse);
  });

  testWidgets('city confirm sends set_city with the id only', (t) async {
    final h = Harness();
    final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion});
    await t.pumpWidget(await h.app(prefs));
    await t.pumpAndSettle();
    expect(find.text('İstanbul'), findsOneWidget); // Turkish letters render
    await t.tap(find.text('Ankara'));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('city-confirm-yes')));
    await t.pumpAndSettle();
    expect(h.acts, [
      {'type': 'set_city', 'city': 'ank'}
    ]);
    expect(find.text('CAMP'), findsOneWidget);
  });

  testWidgets('back from confirm sends nothing', (t) async {
    final h = Harness();
    final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion});
    await t.pumpWidget(await h.app(prefs));
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.text('Bergen'), 200); // the world group is below the fold
    await t.tap(find.text('Bergen'));
    await t.pumpAndSettle();
    await t.tap(find.byKey(const Key('city-confirm-no')));
    await t.pumpAndSettle();
    expect(h.acts, isEmpty);
    expect(find.text('CAMP'), findsNothing);
  });

  testWidgets('English notice and grouping', (t) async {
    final prefs = await freshPrefs();
    await t.pumpWidget(await Harness().app(prefs, locale: const Locale('en')));
    await t.pumpAndSettle();
    expect(find.textContaining('anonymous'), findsWidgets);
  });

  group('settings: the Firebase user id (for ADMIN_UIDS)', () {
    testWidgets('shows the uid as selectable text with a copy button (TR)', (t) async {
      String? copied;
      t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (c) async {
        if (c.method == 'Clipboard.setData') copied = (c.arguments as Map)['text'] as String?;
        return null;
      });
      addTearDown(() => t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
      final h = Harness()..city = 'ist';
      final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion});
      await t.pumpWidget(await h.app(prefs, child: const SettingsScreen(), uid: 'uid-founder-123'));
      await t.pumpAndSettle();
      await t.ensureVisible(find.byKey(const Key('copy-uid')));
      expect(find.text('Kurucu kimliği'), findsOneWidget);
      expect(t.widget<SelectableText>(find.byKey(const Key('settings-uid'))).data, 'uid-founder-123');
      await t.tap(find.byKey(const Key('copy-uid')));
      await t.pump();
      expect(copied, 'uid-founder-123');
      expect(find.text('Kopyalandı'), findsOneWidget);
    });

    testWidgets('English label', (t) async {
      final h = Harness()..city = 'ist';
      final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion});
      await t.pumpWidget(await h.app(prefs, locale: const Locale('en'), child: const SettingsScreen(), uid: 'uid-founder-123'));
      await t.pumpAndSettle();
      await t.ensureVisible(find.byKey(const Key('copy-uid')));
      expect(find.text('Your user ID'), findsOneWidget);
      expect(find.byTooltip('Copy'), findsOneWidget);
    });

    testWidgets('no signed-in user: no row', (t) async {
      final h = Harness()..city = 'ist';
      final prefs = await freshPrefs({'privacy_notice_accepted': privacyNoticeVersion});
      await t.pumpWidget(await h.app(prefs, child: const SettingsScreen()));
      await t.pumpAndSettle();
      expect(find.byKey(const Key('settings-uid')), findsNothing);
      expect(find.byKey(const Key('copy-uid')), findsNothing);
    });
  });
}
