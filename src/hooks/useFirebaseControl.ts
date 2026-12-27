import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  extractFirestoreErrorCode,
  googleProvider,
  testConnection,
} from '../firebase';
import {
  deleteUserCloudData,
  loadControlPrefs,
  loadLocalSyncFlags,
  pullCloudData,
  pushLocalDataToCloud,
  saveControlPrefs,
  saveLocalSyncFlags,
  type LocalSyncFlags,
  type PullResult,
  type PushPayload,
} from '../services/firebaseSync';
import type { AppLanguage, PrivacyVaultSettings } from '../types';

export type FirebaseBusyAction =
  | null
  | 'signin'
  | 'signout'
  | 'save'
  | 'push'
  | 'pull'
  | 'wipe';

export interface FirebaseControlState {
  authReady: boolean;
  user: User | null;
  isEmailVerified: boolean;
  connectionState: 'checking' | 'connected' | 'offline';
  syncFlags: LocalSyncFlags;
  busyAction: FirebaseBusyAction;
  statusMessage: string | null;
  errorMessage: string | null;
  signInGoogle: () => Promise<void>;
  signOutGoogle: () => Promise<void>;
  updateSyncFlags: (patch: Partial<Omit<LocalSyncFlags, 'lastSyncedAt'>>) => Promise<void>;
  pushToCloud: (payload: PushPayload) => Promise<void>;
  pullFromCloud: () => Promise<PullResult | null>;
  wipeCloudData: () => Promise<void>;
  clearFeedback: () => void;
}

function formatFriendlyError(error: unknown, isBn: boolean): string {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();
  const code = extractFirestoreErrorCode(error);

  if (lower.includes('auth/popup-closed-by-user')) {
    return isBn
      ? 'Google সাইন-ইন পপআপ বন্ধ করা হয়েছে।'
      : 'Google sign-in popup was closed before completing.';
  }
  if (lower.includes('auth/popup-blocked')) {
    return isBn
      ? 'ব্রাউজার পপআপ ব্লক করেছে। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
      : 'Sign-in popup was blocked by your browser. Please allow popups and try again.';
  }
  if (lower.includes('auth/unauthorized-domain')) {
    return isBn
      ? 'এই ডোমেইনটি Firebase Auth-এ অনুমোদিত নয়। Firebase Console → Authentication → Authorized domains-এ যোগ করুন।'
      : 'This domain is not authorized in Firebase Auth. Add it under Authorized domains.';
  }
  if (lower.includes('auth/network-request-failed') || code === 'offline') {
    return isBn
      ? 'ইন্টারনেট বা Firestore সংযোগ পাওয়া যায়নি। স্থানীয় ডেটা নিরাপদ আছে।'
      : 'Network or Firestore connection unavailable. Your local data remains safe.';
  }
  if (code === 'permission-denied') {
    return isBn
      ? 'অনুমতি প্রত্যাখ্যান করা হয়েছে (firestore.rules)। ভেরিফায়েড Google অ্যাকাউন্ট দিয়ে সাইন-ইন নিশ্চিত করুন।'
      : 'Permission denied by firestore.rules. Ensure you are signed in with a verified Google account.';
  }
  if (code === 'quota-exceeded') {
    return isBn
      ? 'Firestore কোটা পূর্ণ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।'
      : 'Firestore quota exceeded. Please try again later.';
  }
  return isBn
    ? 'Firebase অপারেশনটি সম্পন্ন করা যায়নি। পুনরায় চেষ্টা করুন।'
    : 'Could not complete the Firebase request. Please try again.';
}

export function useFirebaseControl(
  settings: PrivacyVaultSettings,
  onSettingsPulled?: (patch: Partial<PrivacyVaultSettings>) => void
): FirebaseControlState {
  const isBn: boolean = (settings.language as AppLanguage) === 'bn';

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [connectionState, setConnectionState] = useState<'checking' | 'connected' | 'offline'>(
    'checking'
  );
  const [syncFlags, setSyncFlags] = useState<LocalSyncFlags>(() => loadLocalSyncFlags());
  const [busyAction, setBusyAction] = useState<FirebaseBusyAction>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isEmailVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    saveLocalSyncFlags(syncFlags);
  }, [syncFlags]);

  // Verify Firestore reachability once on startup
  useEffect(() => {
    let active = true;
    testConnection().then((status) => {
      if (active) setConnectionState(status);
    });
    return () => {
      active = false;
    };
  }, []);

  // Listen to auth state and hydrate control preferences if verified owner exists
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser && nextUser.emailVerified) {
        try {
          const remotePrefs = await loadControlPrefs(nextUser.uid);
          if (remotePrefs) {
            setSyncFlags((prev) => ({
              ...prev,
              cloudSyncEnabled: remotePrefs.cloudSyncEnabled,
              syncContacts: remotePrefs.syncContacts,
              syncBlacklist: remotePrefs.syncBlacklist,
              syncHistory: remotePrefs.syncHistory,
            }));
            onSettingsPulled?.({
              language: remotePrefs.language,
              repeatCallerAlertThreshold: remotePrefs.repeatCallerAlertThreshold,
              autoSaveHistory: remotePrefs.autoSaveHistory,
            });
          }
        } catch {
          // Non-fatal on initial silent hydrate; user can retry from panel
        }
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearFeedback = useCallback(() => {
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  const signInGoogle = useCallback(async () => {
    setBusyAction('signin');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        setErrorMessage(
          isBn
            ? 'আপনার Google ইমেইলটি ভেরিফায়েড নয়; ক্লাউড সিঙ্কের জন্য ভেরিফায়েড ইমেইল প্রয়োজন।'
            : 'Your Google email is not verified. Cloud sync requires a verified email.'
        );
      } else {
        setStatusMessage(
          isBn
            ? `${cred.user.email ?? 'Google অ্যাকাউন্ট'} সফলভাবে সংযুক্ত হয়েছে।`
            : `Connected as ${cred.user.email ?? 'Google account'}.`
        );
      }
    } catch (error) {
      setErrorMessage(formatFriendlyError(error, isBn));
    } finally {
      setBusyAction(null);
    }
  }, [isBn]);

  const signOutGoogle = useCallback(async () => {
    setBusyAction('signout');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await signOut(auth);
      setStatusMessage(
        isBn
          ? 'Firebase অ্যাকাউন্ট থেকে সাইন-আউট সম্পন্ন হয়েছে। স্থানীয় ডেটা অপরিবর্তিত আছে।'
          : 'Signed out from Firebase. Your local data remains untouched.'
      );
    } catch (error) {
      setErrorMessage(formatFriendlyError(error, isBn));
    } finally {
      setBusyAction(null);
    }
  }, [isBn]);

  const updateSyncFlags = useCallback(
    async (patch: Partial<Omit<LocalSyncFlags, 'lastSyncedAt'>>) => {
      const nextFlags: LocalSyncFlags = {
        ...syncFlags,
        ...patch,
      };
      setSyncFlags(nextFlags);
      setErrorMessage(null);

      if (!user || !user.emailVerified) return;

      setBusyAction('save');
      try {
        await saveControlPrefs(user.uid, {
          cloudSyncEnabled: nextFlags.cloudSyncEnabled,
          syncContacts: nextFlags.syncContacts,
          syncBlacklist: nextFlags.syncBlacklist,
          syncHistory: nextFlags.syncHistory,
          language: settings.language,
          repeatCallerAlertThreshold: settings.repeatCallerAlertThreshold,
          autoSaveHistory: settings.autoSaveHistory,
        });
        setStatusMessage(
          isBn
            ? 'Firebase কন্ট্রোল পছন্দ ক্লাউডে সংরক্ষিত হয়েছে।'
            : 'Firebase Control preferences saved to cloud.'
        );
      } catch (error) {
        setErrorMessage(formatFriendlyError(error, isBn));
      } finally {
        setBusyAction(null);
      }
    },
    [isBn, settings, syncFlags, user]
  );

  const pushToCloud = useCallback(
    async (payload: PushPayload) => {
      if (!user || !user.emailVerified) {
        setErrorMessage(
          isBn
            ? 'প্রথমে ভেরিফায়েড Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।'
            : 'Sign in with a verified Google account first.'
        );
        return;
      }
      setBusyAction('push');
      setErrorMessage(null);
      setStatusMessage(null);
      try {
        await saveControlPrefs(user.uid, {
          cloudSyncEnabled: syncFlags.cloudSyncEnabled,
          syncContacts: syncFlags.syncContacts,
          syncBlacklist: syncFlags.syncBlacklist,
          syncHistory: syncFlags.syncHistory,
          language: settings.language,
          repeatCallerAlertThreshold: settings.repeatCallerAlertThreshold,
          autoSaveHistory: settings.autoSaveHistory,
        });
        const result = await pushLocalDataToCloud(user.uid, payload, syncFlags);
        const nowIso = new Date().toISOString();
        setSyncFlags((prev) => ({ ...prev, lastSyncedAt: nowIso }));
        setStatusMessage(
          isBn
            ? `ক্লাউডে ব্যাকআপ সম্পন্ন: Contacts ${result.contactsPushed}, Blacklist ${result.blacklistPushed}, History ${result.historyPushed}`
            : `Cloud backup complete: ${result.contactsPushed} contacts, ${result.blacklistPushed} blacklist, ${result.historyPushed} history items.`
        );
      } catch (error) {
        setErrorMessage(formatFriendlyError(error, isBn));
      } finally {
        setBusyAction(null);
      }
    },
    [isBn, settings, syncFlags, user]
  );

  const pullFromCloud = useCallback(async (): Promise<PullResult | null> => {
    if (!user || !user.emailVerified) {
      setErrorMessage(
        isBn
          ? 'প্রথমে ভেরিফায়েড Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।'
          : 'Sign in with a verified Google account first.'
      );
      return null;
    }
    setBusyAction('pull');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const result = await pullCloudData(user.uid, syncFlags);
      const nowIso = new Date().toISOString();
      setSyncFlags((prev) => ({ ...prev, lastSyncedAt: nowIso }));
      const cCount = result.contacts?.length ?? 0;
      const bCount = result.blacklist?.length ?? 0;
      const hCount = result.history?.length ?? 0;
      setStatusMessage(
        isBn
          ? `ক্লাউড থেকে সিঙ্ক সম্পন্ন: Contacts ${cCount}, Blacklist ${bCount}, History ${hCount}`
          : `Pulled from cloud: ${cCount} contacts, ${bCount} blacklist, ${hCount} history items.`
      );
      return result;
    } catch (error) {
      setErrorMessage(formatFriendlyError(error, isBn));
      return null;
    } finally {
      setBusyAction(null);
    }
  }, [isBn, syncFlags, user]);

  const wipeCloudData = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    setBusyAction('wipe');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const deleted = await deleteUserCloudData(user.uid);
      setSyncFlags((prev) => ({ ...prev, cloudSyncEnabled: false, lastSyncedAt: null }));
      setStatusMessage(
        isBn
          ? `আপনার Firebase ক্লাউড থেকে ${deleted}টি রেকর্ড স্থায়ীভাবে মুছে ফেলা হয়েছে।`
          : `Permanently removed ${deleted} record(s) from your Firebase cloud vault.`
      );
    } catch (error) {
      setErrorMessage(formatFriendlyError(error, isBn));
    } finally {
      setBusyAction(null);
    }
  }, [isBn, user]);

  return {
    authReady,
    user,
    isEmailVerified,
    connectionState,
    syncFlags,
    busyAction,
    statusMessage,
    errorMessage,
    signInGoogle,
    signOutGoogle,
    updateSyncFlags,
    pushToCloud,
    pullFromCloud,
    wipeCloudData,
    clearFeedback,
  };
}
