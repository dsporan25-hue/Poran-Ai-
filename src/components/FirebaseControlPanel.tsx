import { useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import { FIREBASE_DATABASE_ID, FIREBASE_PROJECT_ID } from '../firebase';
import type { FirebaseControlState } from '../hooks/useFirebaseControl';
import type { PullResult } from '../services/firebaseSync';
import type {
  AppLanguage,
  BlacklistEntry,
  LocalContact,
  SearchHistoryItem,
} from '../types';

interface FirebaseControlPanelProps {
  language: AppLanguage;
  firebaseControl: FirebaseControlState;
  contacts: LocalContact[];
  blacklist: BlacklistEntry[];
  history: SearchHistoryItem[];
  onMergeCloudData: (result: PullResult) => void;
}

export function FirebaseControlPanel({
  language,
  firebaseControl,
  contacts,
  blacklist,
  history,
  onMergeCloudData,
}: FirebaseControlPanelProps) {
  const isBn = language === 'bn';
  const [confirmCloudWipe, setConfirmCloudWipe] = useState(false);

  const {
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
  } = firebaseControl;

  const isBusy = busyAction !== null;
  const canSyncNow = Boolean(user && isEmailVerified && syncFlags.cloudSyncEnabled);
  const anyCategoryEnabled =
    syncFlags.syncContacts || syncFlags.syncBlacklist || syncFlags.syncHistory;

  const handlePull = async () => {
    const result = await pullFromCloud();
    if (result) {
      onMergeCloudData(result);
    }
  };

  const formatTimestamp = (iso: string | null) => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleString(isBn ? 'bn-BD' : 'en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <section
      aria-labelledby="firebase-control-heading"
      className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E2D45] pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#10B981]/30 bg-[#10B981]/10">
            {connectionState === 'offline' ? (
              <CloudOff className="h-5 w-5 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <Cloud className="h-5 w-5 text-[#34D399]" aria-hidden="true" />
            )}
          </div>
          <div>
            <h2
              id="firebase-control-heading"
              className="text-base font-semibold text-[#F8FAFC]"
            >
              {isBn ? 'Firebase Control ও ক্লাউড সিঙ্ক' : 'Firebase Control & Cloud Sync'}
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              {isBn
                ? 'ঐচ্ছিক ও নিজস্ব Google অ্যাকাউন্টে সুরক্ষিত Firestore ব্যাকআপ। আপনি অনুমতি না দিলে কিছুই আপলোড হয় না।'
                : 'Optional owner-isolated Firestore backup tied to your verified Google account. Nothing uploads without your action.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium">
          <span
            className={`h-2 w-2 rounded-full ${
              connectionState === 'connected'
                ? 'bg-[#10B981]'
                : connectionState === 'offline'
                  ? 'bg-[#FBBF24]'
                  : 'bg-[#64748B]'
            }`}
            aria-hidden="true"
          />
          <span
            className={
              connectionState === 'connected'
                ? 'text-[#34D399]'
                : connectionState === 'offline'
                  ? 'text-[#FBBF24]'
                  : 'text-[#94A3B8]'
            }
          >
            {connectionState === 'connected'
              ? isBn
                ? 'Firestore সংযুক্ত'
                : 'Firestore Connected'
              : connectionState === 'offline'
                ? isBn
                  ? 'অফলাইন'
                  : 'Offline'
                : isBn
                  ? 'যাচাই চলছে...'
                  : 'Checking...'}
          </span>
        </div>
      </div>

      {/* Account Row */}
      {!authReady ? (
        <div className="flex items-center gap-2 py-2 text-xs text-[#94A3B8]">
          <Loader2 className="h-4 w-4 animate-spin text-[#10B981]" aria-hidden="true" />
          <span>{isBn ? 'অ্যাকাউন্ট স্ট্যাটাস লোড হচ্ছে...' : 'Checking authentication state...'}</span>
        </div>
      ) : !user ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1E2D45] bg-[#151F30]/70 p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#F8FAFC]">
              {isBn ? 'Google অ্যাকাউন্ট সংযুক্ত করুন' : 'Connect your Google account'}
            </p>
            <p className="text-xs text-[#94A3B8]">
              {isBn
                ? `প্রজেক্ট: ${FIREBASE_PROJECT_ID} · আপনার ডেটা শুধু আপনিই দেখতে পারবেন।`
                : `Project: ${FIREBASE_PROJECT_ID} · Records are strictly isolated to your UID.`}
            </p>
          </div>
          <button
            type="button"
            onClick={signInGoogle}
            disabled={isBusy}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 text-sm font-semibold text-[#042F2E] transition-colors hover:bg-[#34D399] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {busyAction === 'signin' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <LogIn className="h-4 w-4" aria-hidden="true" />
            )}
            {isBn ? 'Google দিয়ে সাইন-ইন' : 'Sign in with Google'}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Signed-in identity */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1E2D45] bg-[#151F30]/70 p-4">
            <div className="flex min-w-0 items-center gap-3">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? 'Google user'}
                  referrerPolicy="no-referrer"
                  className="h-10 w-10 rounded-full object-cover border border-[#1E2D45] shrink-0"
                />
              ) : (
                <UserCircle2 className="h-10 w-10 text-[#34D399] shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#F8FAFC]">
                  {user.displayName || (isBn ? 'সংযুক্ত অ্যাকাউন্ট' : 'Connected account')}
                </p>
                <p className="truncate text-xs text-[#94A3B8]">{user.email}</p>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] font-medium">
                  <ShieldCheck
                    className={`h-3.5 w-3.5 ${isEmailVerified ? 'text-[#34D399]' : 'text-[#FBBF24]'}`}
                    aria-hidden="true"
                  />
                  <span className={isEmailVerified ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                    {isEmailVerified
                      ? isBn
                        ? 'ভেরিফায়েড অ্যাকাউন্ট · Owner-Isolated'
                        : 'Verified account · Owner-isolated'
                      : isBn
                        ? 'ইমেইল ভেরিফিকেশন প্রয়োজন'
                        : 'Email verification required'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={signOutGoogle}
              disabled={isBusy}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#0F1623] px-3.5 text-xs font-medium text-[#CBD5E1] hover:border-[#2F4361] hover:text-white disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {busyAction === 'signout' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isBn ? 'সাইন-আউট' : 'Sign out'}
            </button>
          </div>

          {/* Master Cloud Sync toggle */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E2D45] pb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                {isBn ? 'ক্লাউড সিঙ্ক নিয়ন্ত্রণ' : 'Enable Cloud Sync'}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {isBn
                  ? 'চালু করলে নির্বাচিত ক্যাটাগরিগুলো ম্যানুয়ালি Push/Pull করতে পারবেন।'
                  : 'Allow manual Push and Pull sync for the selected categories below.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={syncFlags.cloudSyncEnabled}
              disabled={isBusy || !isEmailVerified}
              onClick={() =>
                updateSyncFlags({ cloudSyncEnabled: !syncFlags.cloudSyncEnabled })
              }
              className={`min-h-[40px] rounded-lg border px-4 text-xs font-semibold transition-colors disabled:opacity-50 ${
                syncFlags.cloudSyncEnabled
                  ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399]'
                  : 'border-[#1E2D45] bg-[#151F30] text-[#94A3B8]'
              }`}
            >
              {syncFlags.cloudSyncEnabled
                ? isBn
                  ? 'চালু'
                  : 'On'
                : isBn
                  ? 'বন্ধ'
                  : 'Off'}
            </button>
          </div>

          {/* Per-category controls */}
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              {
                key: 'syncContacts' as const,
                labelBn: 'Contacts',
                labelEn: 'Contacts',
                count: contacts.length,
                checked: syncFlags.syncContacts,
              },
              {
                key: 'syncBlacklist' as const,
                labelBn: 'ব্ল্যাকলিস্ট',
                labelEn: 'Blacklist',
                count: blacklist.length,
                checked: syncFlags.syncBlacklist,
              },
              {
                key: 'syncHistory' as const,
                labelBn: 'সার্চ হিস্ট্রি',
                labelEn: 'Search History',
                count: history.length,
                checked: syncFlags.syncHistory,
              },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={item.checked}
                disabled={isBusy || !isEmailVerified}
                onClick={() => updateSyncFlags({ [item.key]: !item.checked })}
                className={`flex min-h-[60px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-50 ${
                  item.checked
                    ? 'border-[#10B981]/50 bg-[#10B981]/10'
                    : 'border-[#1E2D45] bg-[#151F30]/60'
                }`}
              >
                <div>
                  <p className="text-xs font-semibold text-[#F8FAFC]">
                    {isBn ? item.labelBn : item.labelEn}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#94A3B8] tabular-nums">
                    {isBn ? `স্থানীয়: ${item.count}` : `Local: ${item.count}`}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    item.checked ? 'text-[#34D399]' : 'text-[#64748B]'
                  }`}
                >
                  {item.checked ? (isBn ? 'চালু' : 'ON') : isBn ? 'বন্ধ' : 'OFF'}
                </span>
              </button>
            ))}
          </div>

          {/* Push / Pull Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={isBusy || !canSyncNow || !anyCategoryEnabled}
              onClick={() => pushToCloud({ contacts, blacklist, history })}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 text-sm font-semibold text-[#042F2E] transition-colors hover:bg-[#34D399] disabled:opacity-50"
            >
              {busyAction === 'push' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CloudUpload className="h-4 w-4" aria-hidden="true" />
              )}
              {isBn ? 'ক্লাউডে ব্যাকআপ নিন (Push)' : 'Push Local to Cloud'}
            </button>

            <button
              type="button"
              disabled={isBusy || !canSyncNow || !anyCategoryEnabled}
              onClick={handlePull}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#2F4361] bg-[#151F30] px-4 text-sm font-medium text-[#F8FAFC] transition-colors hover:bg-[#1E2A3F] disabled:opacity-50"
            >
              {busyAction === 'pull' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CloudDownload className="h-4 w-4" aria-hidden="true" />
              )}
              {isBn ? 'ক্লাউড থেকে আনুন (Pull)' : 'Pull Cloud to Local'}
            </button>

            {syncFlags.lastSyncedAt && (
              <span className="text-xs text-[#94A3B8] font-mono tabular-nums">
                {isBn ? 'সর্বশেষ সিঙ্ক: ' : 'Last sync: '}
                {formatTimestamp(syncFlags.lastSyncedAt)}
              </span>
            )}
          </div>

          {/* Wipe Cloud Data */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1E2D45] pt-4">
            <div>
              <h3 className="text-xs font-semibold text-[#F87171]">
                {isBn ? 'ক্লাউডের সব রেকর্ড মুছে ফেলুন' : 'Delete all cloud data'}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {isBn
                  ? 'শুধু Firebase ক্লাউডের কপি মুছবে; ফোনের স্থানীয় ডেটা থাকবে।'
                  : 'Removes only your Firestore cloud backup; local device records stay intact.'}
              </p>
            </div>
            {confirmCloudWipe ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={async () => {
                    await wipeCloudData();
                    setConfirmCloudWipe(false);
                  }}
                  className="min-h-[40px] rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                >
                  {busyAction === 'wipe'
                    ? isBn
                      ? 'মুছছে...'
                      : 'Deleting...'
                    : isBn
                      ? 'হ্যাঁ, ক্লাউড মুছুন'
                      : 'Confirm delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCloudWipe(false)}
                  className="min-h-[40px] rounded-lg border border-[#1E2D45] px-3 text-xs text-[#CBD5E1]"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isBusy || !isEmailVerified}
                onClick={() => setConfirmCloudWipe(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#DC2626]/40 px-3.5 text-xs font-semibold text-[#F87171] hover:bg-[#DC2626]/10 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {isBn ? 'ক্লাউড ডেটা মুছুন' : 'Delete cloud data'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Feedback messages */}
      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-3 text-xs text-[#6EE7B7]"
        >
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-3 text-xs text-[#FCA5A5]"
        >
          {errorMessage}
        </div>
      )}

      {/* Compact DB footer */}
      <p className="text-[11px] font-mono text-[#64748B] break-all">
        {isBn ? 'ডাটাবেস: ' : 'Database: '}
        {FIREBASE_DATABASE_ID}
      </p>
    </section>
  );
}
