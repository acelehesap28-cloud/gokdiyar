// Typed view of POST /v1/mod/queue (server/openapi.yaml, ModQueue).
// Player text is data only: shown to the founder, never pasted into an AI tool.

typedef _Json = Map<String, dynamic>;

class ModName {
  const ModName({required this.nameId, required this.speciesId, required this.kind, required this.text, required this.status, required this.reports, required this.createdAt});
  final String nameId, speciesId;

  /// guided | free
  final String kind;
  final String text;

  /// pending | approved | hidden
  final String status;
  final int reports;
  final int createdAt;
  factory ModName.fromJson(_Json j) => ModName(
        nameId: j['nameId'] as String,
        speciesId: j['speciesId'] as String,
        kind: j['kind'] as String,
        text: j['text'] as String,
        status: j['status'] as String,
        reports: (j['reports'] as num).toInt(),
        createdAt: (j['createdAt'] as num).toInt(),
      );
}

class ModPlate {
  const ModPlate(this.speciesId, this.reports);
  final String speciesId;
  final int reports;
  factory ModPlate.fromJson(_Json j) => ModPlate(j['speciesId'] as String, (j['reports'] as num).toInt());
}

class ModQueue {
  const ModQueue(this.names, this.plates);
  final List<ModName> names;
  final List<ModPlate> plates;
  bool get isEmpty => names.isEmpty && plates.isEmpty;
  factory ModQueue.fromJson(_Json j) => ModQueue(
        [for (final n in j['names'] as List) ModName.fromJson(n as _Json)],
        [for (final p in j['plates'] as List) ModPlate.fromJson(p as _Json)],
      );
}

/// The reason codes a decision carries (server ModReason).
const modReasons = ['ok', 'profanity', 'real_person', 'brand', 'politics_religion', 'sexual', 'drugs_gambling', 'impersonation', 'unsuitable'];
