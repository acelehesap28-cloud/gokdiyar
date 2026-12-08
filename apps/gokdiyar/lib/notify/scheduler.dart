import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

import '../l10n/app_localizations.dart';
import 'policy.dart';

const prefDawn = 'notify_dawn';
const prefCampfire = 'notify_campfire';

/// The device's time zone; unknown or unreadable → Europe/Istanbul.
Future<tz.Location> deviceLocation(Future<String> Function() name) async {
  try {
    return tz.getLocation(await name());
  } catch (_) {
    return tz.getLocation('Europe/Istanbul');
  }
}

NotifyPrefs readPrefs(SharedPreferences p) => NotifyPrefs(dawn: p.getBool(prefDawn) ?? false, campfire: p.getBool(prefCampfire) ?? false);

/// Schedules the calm notifications with inexact alarms (no exact-alarm
/// permission). Rebuilt from scratch on every start and resume, in the
/// device's current zone.
class NotificationScheduler {
  NotificationScheduler([FlutterLocalNotificationsPlugin? plugin]) : _plugin = plugin ?? FlutterLocalNotificationsPlugin();
  final FlutterLocalNotificationsPlugin _plugin;
  bool _ready = false;

  Future<void> _init() async {
    if (_ready) return;
    tzdata.initializeTimeZones();
    await _plugin.initialize(const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')));
    _ready = true;
  }

  /// Asks Android 13+ for permission; false when the user says no.
  Future<bool> requestPermission() async {
    await _init();
    final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    return await android?.requestNotificationsPermission() ?? true;
  }

  Future<void> cancelAll() async {
    await _init();
    await _plugin.cancelAll();
  }

  Future<void> reschedule(SharedPreferences prefs, AppLocalizations l) async {
    await _init();
    await _plugin.cancelAll();
    final loc = await deviceLocation(() async => await FlutterTimezone.getLocalTimezone());
    tz.setLocalLocation(loc);
    const details = NotificationDetails(
      android: AndroidNotificationDetails('camp', 'Kamp', importance: Importance.defaultImportance, priority: Priority.defaultPriority),
    );
    var id = 0;
    for (final n in plannedNotifications(tz.TZDateTime.now(loc), loc, readPrefs(prefs))) {
      final dawn = n.kind == NotifyKind.dawn;
      await _plugin.zonedSchedule(
        id++,
        dawn ? l.notifDawnTitle : l.notifCampfireTitle,
        dawn ? l.notifDawnBody : l.notifCampfireBody,
        n.time,
        details,
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      );
    }
  }
}
