import type {
  AppLanguage,
  BlacklistEntry,
  HistoryKind,
  LocalContact,
  RiskLevel,
  SearchHistoryItem,
} from '../types';

export const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
export const E164_PATTERN = /^\+[0-9]{6,18}$/;

export function sanitizeDocId(raw: string): string {
  const cleaned = (raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

export function clampText(raw: string | undefined, maxLen: number): string {
  return (raw ?? '').trim().slice(0, maxLen);
}

export interface FirebaseControlPreferences {
  cloudSyncEnabled: boolean;
  syncContacts: boolean;
  syncBlacklist: boolean;
  syncHistory: boolean;
  language: AppLanguage;
  repeatCallerAlertThreshold: number;
  autoSaveHistory: boolean;
}

export function sanitizeControlPrefs(
  uid: string,
  prefs: FirebaseControlPreferences
) {
  return {
    ownerId: clampText(uid, 128),
    cloudSyncEnabled: Boolean(prefs.cloudSyncEnabled),
    syncContacts: Boolean(prefs.syncContacts),
    syncBlacklist: Boolean(prefs.syncBlacklist),
    syncHistory: Boolean(prefs.syncHistory),
    language: prefs.language === 'en' ? ('en' as const) : ('bn' as const),
    repeatCallerAlertThreshold: Math.min(
      10,
      Math.max(1, Math.round(Number(prefs.repeatCallerAlertThreshold) || 2))
    ),
    autoSaveHistory: Boolean(prefs.autoSaveHistory),
  };
}

export function sanitizeBlacklistPayload(uid: string, entry: BlacklistEntry) {
  const validCategories = new Set<BlacklistEntry['category']>([
    'scam',
    'spam',
    'harassment',
    'fake-id',
    'other',
  ]);
  const e164 = clampText(entry.e164, 20);
  if (!E164_PATTERN.test(e164)) {
    return null;
  }
  return {
    docId: sanitizeDocId(e164.replace('+', 'e_')),
    data: {
      ownerId: clampText(uid, 128),
      e164,
      displayPhone: clampText(entry.displayPhone || e164, 40) || e164,
      label: clampText(entry.label, 120) || 'Unknown caller',
      reason: clampText(entry.reason, 500) || 'Flagged by user',
      category: validCategories.has(entry.category) ? entry.category : ('other' as const),
      reportCount: Math.min(1000, Math.max(1, Math.round(entry.reportCount || 1))),
    },
  };
}

export function sanitizeContactPayload(uid: string, contact: LocalContact) {
  const e164 = clampText(contact.e164, 20);
  if (!E164_PATTERN.test(e164)) {
    return null;
  }
  const name = clampText(contact.name, 120);
  if (!name) return null;
  const base: {
    ownerId: string;
    name: string;
    rawPhone: string;
    e164: string;
    note?: string;
  } = {
    ownerId: clampText(uid, 128),
    name,
    rawPhone: clampText(contact.rawPhone || e164, 40) || e164,
    e164,
  };
  const cleanNote = clampText(contact.note, 300);
  if (cleanNote) {
    base.note = cleanNote;
  }
  return {
    docId: sanitizeDocId(e164.replace('+', 'c_')),
    data: base,
  };
}

export function sanitizeHistoryPayload(uid: string, item: SearchHistoryItem) {
  const validKinds = new Set<HistoryKind>([
    'phone',
    'whatsapp',
    'imo',
    'facebook',
    'scam',
    'caller',
  ]);
  const validRisks = new Set<RiskLevel>([
    'LOW RISK',
    'MEDIUM RISK',
    'HIGH RISK',
    'INSUFFICIENT INFORMATION',
  ]);
  const query = clampText(item.query, 240);
  const summary = clampText(item.summary, 500);
  if (!query || !summary || !validKinds.has(item.kind)) {
    return null;
  }
  const data: {
    ownerId: string;
    kind: HistoryKind;
    query: string;
    summary: string;
    riskLevel?: RiskLevel;
    operator?: string;
    matchedContactName?: string;
    isBlacklisted?: boolean;
  } = {
    ownerId: clampText(uid, 128),
    kind: item.kind,
    query,
    summary,
  };
  if (item.riskLevel && validRisks.has(item.riskLevel)) {
    data.riskLevel = item.riskLevel;
  }
  const op = clampText(item.operator, 80);
  if (op) data.operator = op;
  const matched = clampText(item.matchedContactName, 120);
  if (matched) data.matchedContactName = matched;
  if (typeof item.isBlacklisted === 'boolean') {
    data.isBlacklisted = item.isBlacklisted;
  }
  return {
    docId: sanitizeDocId(item.id),
    data,
  };
}
