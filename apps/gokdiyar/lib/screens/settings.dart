import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../app/account.dart';
import '../app/game_controller.dart';
import '../app/providers.dart';
import '../l10n/app_localizations.dart';
import '../net/api.dart';
import '../notify/scheduler.dart';
import 'privacy.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});
  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  String? _note;

  Future<void> _toggle(String key, bool on) async {
    final prefs = ref.read(prefsProvider);
    final l = AppLocalizations.of(context);
    if (on && !await ref.read(schedulerProvider).requestPermission()) {
      setState(() => _note = l.settingsNotifDenied);
      return; // the toggle stays off when Android says no
    }
    await prefs.setBool(key, on);
    setState(() => _note = null);
    await ref.read(schedulerProvider).reschedule(prefs, l);
  }

  Future<void> _delete() async {
    final l = AppLocalizations.of(context);
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.deleteConfirmTitle),
        content: Text(l.deleteConfirmBody),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(l.deleteConfirmNo)),
          FilledButton(key: const Key('delete-yes'), onPressed: () => Navigator.pop(ctx, true), child: Text(l.deleteConfirmYes)),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    try {
      await deleteAccountFlow(ref.read(accountServicesProvider), ref.read(prefsProvider));
    } on ApiUnavailable {
      if (mounted) setState(() => _note = l.deleteFailed);
      return;
    }
    await ref.read(crashReportsProvider)(false);
    ref.read(noticeProvider.notifier).reset();
    ref.invalidate(gameProvider);
    if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final prefs = ref.watch(prefsProvider);
    final code = ref.watch(gameProvider).state?.player.accountCode;
    final uid = ref.watch(firebaseUidProvider);
    final small = Theme.of(context).textTheme.bodySmall;
    return Scaffold(
      appBar: AppBar(title: Text(l.settingsTitle)),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Text(l.settingsNotifications, style: Theme.of(context).textTheme.titleSmall),
        SwitchListTile(title: Text(l.settingsNotifDawn), value: prefs.getBool(prefDawn) ?? false, onChanged: (v) => _toggle(prefDawn, v)),
        SwitchListTile(title: Text(l.settingsNotifCampfire), value: prefs.getBool(prefCampfire) ?? false, onChanged: (v) => _toggle(prefCampfire, v)),
        if (_note != null) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(_note!)),
        SwitchListTile(
          key: const Key('crash-switch'),
          title: Text(l.settingsCrashReports),
          value: prefs.getBool(crashPrefKey) ?? false,
          onChanged: (v) async {
            await prefs.setBool(crashPrefKey, v);
            await ref.read(crashReportsProvider)(v);
            setState(() {});
          },
        ),
        const Divider(height: 32),
        ListTile(
          title: Text(l.settingsPrivacy),
          onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
            builder: (_) => PrivacyScreen(showOptIn: false, onAccept: (_) async => Navigator.of(context).pop()),
          )),
        ),
        Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(l.settingsAttribution, style: Theme.of(context).textTheme.bodySmall)),
        if (code != null) SelectableText(l.settingsAccountCode(code)),
        if (uid != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Row(children: [
              Text(l.settingsUserId, style: small),
              const SizedBox(width: 8),
              Expanded(child: SelectableText(uid, key: const Key('settings-uid'), style: small, maxLines: 1)),
              IconButton(
                key: const Key('copy-uid'),
                tooltip: l.settingsCopy,
                visualDensity: VisualDensity.compact,
                iconSize: 18,
                icon: const Icon(Icons.copy),
                onPressed: () async {
                  await Clipboard.setData(ClipboardData(text: uid));
                  if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l.settingsCopied)));
                },
              ),
            ]),
          ),
        const Divider(height: 32),
        OutlinedButton(key: const Key('delete-account'), onPressed: _delete, child: Text(l.settingsDelete)),
      ]),
    );
  }
}
