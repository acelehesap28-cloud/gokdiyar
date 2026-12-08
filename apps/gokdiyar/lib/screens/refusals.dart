import '../l10n/app_localizations.dart';

/// A calm sentence for each server ErrorCode (server/openapi.yaml).
String refusalText(AppLocalizations l, String code) => switch (code) {
      'unauthorized' || 'auth_unavailable' || 'misconfigured' || 'internal' || 'not_found' => l.errServer,
      'RATE_LIMITED' => l.errRateLimited,
      'INVALID_REQUEST' || 'PAYLOAD_TOO_LARGE' => l.errInvalid,
      'IDEMPOTENCY_CONFLICT' || 'RETRY' => l.errRetry,
      'FEEDS_UNAVAILABLE' => l.errFeeds,
      'CITY_NOT_SET' => l.errCityNotSet,
      'RELOCATION_COOLDOWN' => l.errRelocationCooldown,
      'DRAW_ALREADY_CLAIMED' => l.errDrawClaimed,
      'INSUFFICIENT_FUNDS' => l.errInsufficient,
      'CRAFT_QUEUE_FULL' => l.errCraftQueueFull,
      'CRAFT_NOT_READY' => l.errCraftNotReady,
      'UNKNOWN_CRAFT' => l.errUnknownCraft,
      'NO_FLASK' => l.errNoFlask,
      'NOTHING_TO_PROTECT' => l.errNothingToProtect,
      'SURVEY_NOT_FOUND' || 'SURVEY_ALREADY_SOLD' => l.errSurveyGone,
      'DAILY_SALE_CAP' => l.errDailySaleCap,
      'PATRON_BUDGET_EXHAUSTED' => l.errPatronBudget,
      _ => l.errGeneric,
    };
