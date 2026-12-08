import 'package:flutter/material.dart';

import '../l10n/app_localizations.dart';

/// Bump when the notice text changes in substance: players see it again.
const privacyNoticeVersion = 1;
const privacyPrefKey = 'privacy_notice_accepted';

class PrivacyScreen extends StatelessWidget {
  const PrivacyScreen({super.key, required this.onAccept});
  final Future<void> Function() onAccept;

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
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: FilledButton(key: const Key('privacy-accept'), onPressed: onAccept, child: Text(l.privacyAccept)),
            ),
          ]),
        ),
      ),
    );
  }
}
