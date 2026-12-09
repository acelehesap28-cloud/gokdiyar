import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The map and globe ship only once the founder approves their painted art
/// (plan 1E, Ruling R8). Until then the camp header hides both buttons; the
/// assets under assets/world/ are placeholders.
const bool kWorldArtApproved = false;

/// [kWorldArtApproved], overridable so widget tests can cover both states.
final worldArtApprovedProvider = Provider<bool>((ref) => kWorldArtApproved);
