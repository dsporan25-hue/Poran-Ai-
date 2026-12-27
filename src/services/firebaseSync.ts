import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BlacklistEntry,
  LocalContact,
  SearchHistoryItem,
} from '../types';
import {
  sanitizeBlacklistPayload,
  sanitizeContactPayload,
  sanitizeControlPrefs,
  sanitizeHistoryPayload,
  type FirebaseControlPreferences,
} from '../utils/firebaseValidation';

const SYNC_PREFS_STORAGE_KEY = 'poran_ai_firebase_sync_prefs_v1';
const MAX_SYNC_ITEMS = 100;
const BATCH_CHUNK_SIZE = 400;

export interface LocalSyncFlags {
  cloudSyncEnabled: boolean;
  syncContacts: boolean;
  syncBlacklist: boolean;
  syncHistory: boolean;
  lastSyncedAt: string | null;
}

export const DEFAULT_LOCAL_SYNC_FLAGS: LocalSyncFlags = {
  cloudSyncEnabled: false,
  syncContacts: true,
  syncBlacklist: true,
  syncHistory: true,
  lastSyncedAt: null,
};

export function loadLocalSyncFlags(): LocalSyncFlags {
  if (typeof window === 'undefined') return DEFAULT_LOCAL_SYNC_FLAGS;
  try {
    const raw = window.localStorage.getItem(SYNC_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_LOCAL_SYNC_FLAGS;
    const parsed = JSON.parse(raw) as Partial<LocalSyncFlags>;
    return {
      cloudSyncEnabled: Boolean(parsed.cloudSyncEnabled),
      syncContacts: parsed.syncContacts !== false,
      syncBlacklist: parsed.syncBlacklist !== false,
      syncHistory: parsed.syncHistory !== false,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return DEFAULT_LOCAL_SYNC_FLAGS;
  }
}

export function saveLocalSyncFlags(flags: LocalSyncFlags): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SYNC_PREFS_STORAGE_KEY, JSON.stringify(flags));
  } catch {
    // Ignore local storage quota errors
  }
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: unknown }).toDate === 'function') {
    try {
      return ((val as { toDate: () => Date }).toDate()).toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

export async function loadControlPrefs(
  uid: string
): Promise<FirebaseControlPreferences | null> {
  const path = `users/${uid}/settings/control`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'control'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      cloudSyncEnabled: Boolean(data.cloudSyncEnabled),
      syncContacts: Boolean(data.syncContacts),
      syncBlacklist: Boolean(data.syncBlacklist),
      syncHistory: Boolean(data.syncHistory),
      language: data.language === 'en' ? 'en' : 'bn',
      repeatCallerAlertThreshold: Math.min(
        10,
        Math.max(1, Math.round(Number(data.repeatCallerAlertThreshold) || 2))
      ),
      autoSaveHistory: Boolean(data.autoSaveHistory),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveControlPrefs(
  uid: string,
  prefs: FirebaseControlPreferences
): Promise<void> {
  const path = `users/${uid}/settings/control`;
  const ref = doc(db, 'users', uid, 'settings', 'control');
  const clean = sanitizeControlPrefs(uid, prefs);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        cloudSyncEnabled: clean.cloudSyncEnabled,
        syncContacts: clean.syncContacts,
        syncBlacklist: clean.syncBlacklist,
        syncHistory: clean.syncHistory,
        language: clean.language,
        repeatCallerAlertThreshold: clean.repeatCallerAlertThreshold,
        autoSaveHistory: clean.autoSaveHistory,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function listExistingDocIds(uid: string, colName: 'contacts' | 'blacklist' | 'history'): Promise<Set<string>> {
  const path = `users/${uid}/${colName}`;
  try {
    const q = query(
      collection(db, 'users', uid, colName),
      where('ownerId', '==', uid),
      limit(MAX_SYNC_ITEMS)
    );
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface PushPayload {
  contacts: LocalContact[];
  blacklist: BlacklistEntry[];
  history: SearchHistoryItem[];
}

export interface PushResult {
  contactsPushed: number;
  blacklistPushed: number;
  historyPushed: number;
}

export async function pushLocalDataToCloud(
  uid: string,
  payload: PushPayload,
  flags: Pick<LocalSyncFlags, 'syncContacts' | 'syncBlacklist' | 'syncHistory'>
): Promise<PushResult> {
  let contactsPushed = 0;
  let blacklistPushed = 0;
  let historyPushed = 0;

  const ops: { apply: (batch: ReturnType<typeof writeBatch>) => void; path: string }[] = [];

  if (flags.syncContacts && payload.contacts.length > 0) {
    const existingIds = await listExistingDocIds(uid, 'contacts');
    const seen = new Set<string>();
    for (const item of payload.contacts.slice(0, MAX_SYNC_ITEMS)) {
      const sanitized = sanitizeContactPayload(uid, item);
      if (!sanitized || seen.has(sanitized.docId)) continue;
      seen.add(sanitized.docId);
      const ref = doc(db, 'users', uid, 'contacts', sanitized.docId);
      const path = `users/${uid}/contacts/${sanitized.docId}`;
      if (existingIds.has(sanitized.docId)) {
        const updatePayload: Record<string, unknown> = {
          name: sanitized.data.name,
          rawPhone: sanitized.data.rawPhone,
          e164: sanitized.data.e164,
          updatedAt: serverTimestamp(),
        };
        if (sanitized.data.note !== undefined) {
          updatePayload.note = sanitized.data.note;
        }
        ops.push({ path, apply: (batch) => batch.update(ref, updatePayload) });
      } else {
        ops.push({
          path,
          apply: (batch) =>
            batch.set(ref, {
              ...sanitized.data,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      }
      contactsPushed += 1;
    }
  }

  if (flags.syncBlacklist && payload.blacklist.length > 0) {
    const existingIds = await listExistingDocIds(uid, 'blacklist');
    const seen = new Set<string>();
    for (const item of payload.blacklist.slice(0, MAX_SYNC_ITEMS)) {
      const sanitized = sanitizeBlacklistPayload(uid, item);
      if (!sanitized || seen.has(sanitized.docId)) continue;
      seen.add(sanitized.docId);
      const ref = doc(db, 'users', uid, 'blacklist', sanitized.docId);
      const path = `users/${uid}/blacklist/${sanitized.docId}`;
      if (existingIds.has(sanitized.docId)) {
        ops.push({
          path,
          apply: (batch) =>
            batch.update(ref, {
              displayPhone: sanitized.data.displayPhone,
              label: sanitized.data.label,
              reason: sanitized.data.reason,
              category: sanitized.data.category,
              reportCount: sanitized.data.reportCount,
              updatedAt: serverTimestamp(),
            }),
        });
      } else {
        ops.push({
          path,
          apply: (batch) =>
            batch.set(ref, {
              ...sanitized.data,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
        });
      }
      blacklistPushed += 1;
    }
  }

  if (flags.syncHistory && payload.history.length > 0) {
    // History rules disallow updates (allow update: if false), so only create missing entries.
    const existingIds = await listExistingDocIds(uid, 'history');
    const seen = new Set<string>();
    for (const item of payload.history.slice(0, MAX_SYNC_ITEMS)) {
      const sanitized = sanitizeHistoryPayload(uid, item);
      if (!sanitized || seen.has(sanitized.docId) || existingIds.has(sanitized.docId)) continue;
      seen.add(sanitized.docId);
      const ref = doc(db, 'users', uid, 'history', sanitized.docId);
      const path = `users/${uid}/history/${sanitized.docId}`;
      ops.push({
        path,
        apply: (batch) =>
          batch.set(ref, {
            ...sanitized.data,
            createdAt: serverTimestamp(),
          }),
      });
      historyPushed += 1;
    }
  }

  // Commit in safe Firestore batch chunks
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((op) => op.apply(batch));
    const samplePath = chunk[0]?.path ?? `users/${uid}`;
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, samplePath);
    }
  }

  return { contactsPushed, blacklistPushed, historyPushed };
}

export interface PullResult {
  contacts: LocalContact[] | null;
  blacklist: BlacklistEntry[] | null;
  history: SearchHistoryItem[] | null;
}

export async function pullCloudData(
  uid: string,
  flags: Pick<LocalSyncFlags, 'syncContacts' | 'syncBlacklist' | 'syncHistory'>
): Promise<PullResult> {
  let contacts: LocalContact[] | null = null;
  let blacklist: BlacklistEntry[] | null = null;
  let history: SearchHistoryItem[] | null = null;

  if (flags.syncContacts) {
    const path = `users/${uid}/contacts`;
    try {
      const q = query(
        collection(db, 'users', uid, 'contacts'),
        where('ownerId', '==', uid),
        limit(MAX_SYNC_ITEMS)
      );
      const snap = await getDocs(q);
      contacts = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? ''),
          rawPhone: String(data.rawPhone ?? data.e164 ?? ''),
          e164: String(data.e164 ?? ''),
          note: typeof data.note === 'string' && data.note.length > 0 ? data.note : undefined,
          createdAt: toIsoString(data.createdAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  if (flags.syncBlacklist) {
    const path = `users/${uid}/blacklist`;
    try {
      const q = query(
        collection(db, 'users', uid, 'blacklist'),
        where('ownerId', '==', uid),
        limit(MAX_SYNC_ITEMS)
      );
      const snap = await getDocs(q);
      blacklist = snap.docs.map((d) => {
        const data = d.data();
        const cat = String(data.category ?? 'other');
        const safeCat: BlacklistEntry['category'] =
          cat === 'scam' || cat === 'spam' || cat === 'harassment' || cat === 'fake-id'
            ? cat
            : 'other';
        return {
          id: d.id,
          e164: String(data.e164 ?? ''),
          displayPhone: String(data.displayPhone ?? data.e164 ?? ''),
          label: String(data.label ?? 'Unknown caller'),
          reason: String(data.reason ?? ''),
          category: safeCat,
          reportCount: Math.max(1, Number(data.reportCount) || 1),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  if (flags.syncHistory) {
    const path = `users/${uid}/history`;
    try {
      const q = query(
        collection(db, 'users', uid, 'history'),
        where('ownerId', '==', uid),
        limit(MAX_SYNC_ITEMS)
      );
      const snap = await getDocs(q);
      history = snap.docs
        .map((d) => {
          const data = d.data();
          const kindRaw = String(data.kind ?? 'phone');
          const safeKind: SearchHistoryItem['kind'] =
            kindRaw === 'whatsapp' ||
            kindRaw === 'imo' ||
            kindRaw === 'facebook' ||
            kindRaw === 'scam' ||
            kindRaw === 'caller'
              ? kindRaw
              : 'phone';
          const riskRaw = typeof data.riskLevel === 'string' ? data.riskLevel : undefined;
          const safeRisk: SearchHistoryItem['riskLevel'] =
            riskRaw === 'LOW RISK' ||
            riskRaw === 'MEDIUM RISK' ||
            riskRaw === 'HIGH RISK' ||
            riskRaw === 'INSUFFICIENT INFORMATION'
              ? riskRaw
              : undefined;
          return {
            id: d.id,
            kind: safeKind,
            query: String(data.query ?? ''),
            summary: String(data.summary ?? ''),
            riskLevel: safeRisk,
            operator: typeof data.operator === 'string' ? data.operator : undefined,
            matchedContactName:
              typeof data.matchedContactName === 'string' ? data.matchedContactName : undefined,
            isBlacklisted: typeof data.isBlacklisted === 'boolean' ? data.isBlacklisted : undefined,
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  return { contacts, blacklist, history };
}

export async function deleteUserCloudData(uid: string): Promise<number> {
  const collections: ('contacts' | 'blacklist' | 'history')[] = [
    'contacts',
    'blacklist',
    'history',
  ];
  let totalDeleted = 0;

  for (const colName of collections) {
    const path = `users/${uid}/${colName}`;
    try {
      const q = query(
        collection(db, 'users', uid, colName),
        where('ownerId', '==', uid),
        limit(MAX_SYNC_ITEMS)
      );
      const snap = await getDocs(q);
      if (snap.empty) continue;
      const batch = writeBatch(db);
      snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
      await batch.commit();
      totalDeleted += snap.size;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  // Delete control settings document if present
  const settingsPath = `users/${uid}/settings/control`;
  try {
    const settingsRef = doc(db, 'users', uid, 'settings', 'control');
    const settingsSnap = await getDoc(settingsRef);
    if (settingsSnap.exists()) {
      const batch = writeBatch(db);
      batch.delete(settingsRef);
      await batch.commit();
      totalDeleted += 1;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, settingsPath);
  }

  return totalDeleted;
}
