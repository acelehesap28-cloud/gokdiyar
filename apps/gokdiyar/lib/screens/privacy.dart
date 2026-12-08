import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/providers.dart';
import '../l10n/app_localizations.dart';

/// Bump when the notice text changes in substance: players see it again.
const privacyNoticeVersion = 1;
const privacyPrefKey = 'privacy_notice_accepted';

/// Whether the current privacy notice was accepted (survives restarts, resets on account deletion).
class NoticeController extends Notifier<bool> {
  @override
  bool build() => (ref.read(prefsProvider).getInt(privacyPrefKey) ?? 0) >= privacyNoticeVersion;

  Future<void> accept({required bool crashReports}) async {
    final prefs = ref.read(prefsProvider);
    await prefs.setInt(privacyPrefKey, privacyNoticeVersion);
    await prefs.setBool(crashPrefKey, crashReports);
    await ref.read(crashReportsProvider)(crashReports);
    state = true;
  }

  /// After account deletion: the next player starts from the notice.
  void reset() => state = false;
}

final noticeProvider = NotifierProvider<NoticeController, bool>(NoticeController.new);

class PrivacyScreen extends StatefulWidget {
  const PrivacyScreen({super.key, required this.onAccept, this.showOptIn = true});
  final Future<void> Function(bool crashReports) onAccept;
  final bool showOptIn;
  @override
  State<PrivacyScreen> createState() => _PrivacyScreenState();
}

class _PrivacyScreenState extends State<PrivacyScreen> {
  bool _crash = false; // off unless the player ticks it

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 28, 24, 16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(l.privacyTitle, style: const TextStyle(fontFamily: 'Fraunces', fontSize: 30)),
            const SizedBox(height: 16),
            Expanded(child: SingleChildScrollView(child: Text(l.privacyBody, style: const TextStyle(height: 1.45)))),
            if (widget.showOptIn)
              CheckboxListTile(
                key: const Key('crash-optin'),
                contentPadding: EdgeInsets.zero,
                value: _crash,
                onChanged: (v) => setState(() => _crash = v ?? false),
                title: Text(l.privacyCrashOptIn, style: const TextStyle(fontSize: 13)),
              ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: FilledButton(key: const Key('privacy-accept'), onPressed: () => widget.onAccept(_crash), child: Text(l.privacyAccept)),
            ),
          ]),
        ),
      ),
    );
  }
}
