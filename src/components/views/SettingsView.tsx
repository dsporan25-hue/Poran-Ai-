import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  RefreshCw,
  Shield,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type {
  AIModelId,
  AppLanguage,
  AssistantRole,
  BlacklistEntry,
  FemaleVoiceId,
  LocalContact,
  NavView,
  PermissionKey,
  PermissionStatusState,
  PrivacyVaultSettings,
  SearchHistoryItem,
  SupportedChatLanguage,
} from '../../types';
import { PERMISSION_DEFINITIONS } from '../../utils/i18n';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import type { FirebaseControlState } from '../../hooks/useFirebaseControl';
import type { PullResult } from '../../services/firebaseSync';
import { FirebaseControlPanel } from '../FirebaseControlPanel';

interface SettingsViewProps {
  language: AppLanguage;
  settings: PrivacyVaultSettings;
  permissionStatuses: Record<PermissionKey, PermissionStatusState>;
  firebaseControl: FirebaseControlState;
  contacts: LocalContact[];
  blacklist: BlacklistEntry[];
  history: SearchHistoryItem[];
  onMergeCloudData: (result: PullResult) => void;
  onUpdateSettings: (patch: Partial<PrivacyVaultSettings>) => void;
  onRequestPermission: (key: PermissionKey) => void;
  onRefreshPermissions: () => void;
  onExportEncryptedBackup: (passphrase: string) => Promise<void>;
  onWipeAllData: () => void;
  onNavigate?: (view: NavView) => void;
}

const ORDERED_PERMISSIONS: PermissionKey[] = [
  'notifications',
  'camera',
  'microphone',
  'contacts',
  'clipboard',
  'internet',
  'call_screening',
  'call_log',
  'phone_state',
];

export function SettingsView({
  language,
  settings,
  permissionStatuses,
  firebaseControl,
  contacts,
  blacklist,
  history,
  onMergeCloudData,
  onUpdateSettings,
  onRequestPermission,
  onRefreshPermissions,
  onExportEncryptedBackup,
  onWipeAllData,
  onNavigate,
}: SettingsViewProps) {
  const isBn = language === 'bn';
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [backupMsg, setBackupMsg] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const statusLabel = (state: PermissionStatusState): { text: string; cls: string } => {
    switch (state) {
      case 'granted':
        return { text: isBn ? 'অনুমোদিত (Active)' : 'Granted', cls: 'text-[#4ADE80]' };
      case 'denied':
        return { text: isBn ? 'বাতিল / বন্ধ' : 'Denied', cls: 'text-[#F87171]' };
      case 'unsupported':
        return { text: isBn ? 'ব্রাউজারে অসমর্থিত' : 'Unsupported', cls: 'text-[#64748B]' };
      case 'android_only':
        return { text: isBn ? 'Native Android only' : 'Native Android only', cls: 'text-[#FBBF24]' };
      default:
        return { text: isBn ? 'প্রয়োজন হলে জিজ্ঞেস করবে' : 'Ask on use', cls: 'text-[#CBD5E1]' };
    }
  };

  const handleExport = async () => {
    if (backupPassphrase.trim().length < 6) {
      setBackupMsg(
        isBn
          ? 'এনক্রিপ্টেড ব্যাকআপের জন্য অন্তত ৬ অক্ষরের পাসফ্রেজ দিন।'
          : 'Enter at least a 6-character passphrase to encrypt your backup.'
      );
      return;
    }
    await onExportEncryptedBackup(backupPassphrase.trim());
    setBackupPassphrase('');
    setBackupMsg(
      isBn
        ? 'AES-256-GCM এনক্রিপ্টেড ব্যাকআপ ফাইল ডাউনলোড হয়েছে।'
        : 'Encrypted AES-256-GCM backup file downloaded.'
    );
  };

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'সেটিংস ও Smart Permission Manager' : 'Settings & Smart Permissions'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'ভাষা, অনুমতি, স্থানীয় ডেটা এনক্রিপশন ও অ্যাপ ইনস্টলেশন নিয়ন্ত্রণ করুন।'
            : 'Manage language, runtime permissions, local encrypted backup, and app preferences.'}
        </p>
      </header>

      {/* Firebase Control & Optional Owner-Isolated Cloud Sync */}
      <FirebaseControlPanel
        language={language}
        firebaseControl={firebaseControl}
        contacts={contacts}
        blacklist={blacklist}
        history={history}
        onMergeCloudData={onMergeCloudData}
      />

      {/* AI Brain, Female Voice & Memory Preferences */}
      <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6 space-y-5">
        <div className="border-b border-[#1E2D45] pb-3">
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            {isBn ? 'AI ব্রেইন, কণ্ঠ ও মেমোরি সেটিংস' : 'AI Brain, Voice & Memory'}
          </h2>
          <p className="text-xs text-[#94A3B8]">
            {isBn
              ? 'কনফিগারযোগ্য Gemini মডেল, নারী কণ্ঠের গতি, ওয়েব সার্চ ও মেমোরি নিয়ন্ত্রণ করুন।'
              : 'Configure the active AI model, assistant role, female voice speed, web search, and memory.'}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="settings-ai-model" className="block text-xs font-medium text-[#94A3B8]">
              {isBn ? 'AI মডেল (Configurable)' : 'AI Model'}
            </label>
            <select
              id="settings-ai-model"
              value={settings.defaultModel ?? 'gemini-helium'}
              onChange={(e) => onUpdateSettings({ defaultModel: e.target.value as AIModelId })}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
            >
              <option value="gemini-helium">gemini-helium ({isBn ? 'সুষম ও দ্রুত' : 'Balanced Default'})</option>
              <option value="gemini-4-hydrogen">gemini-4-hydrogen ({isBn ? 'উন্নত যুক্তি' : 'Enhanced Reasoning'})</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite ({isBn ? 'অতি দ্রুত ও হালকা' : 'Fast Lightweight'})</option>
            </select>
          </div>

          <div>
            <label htmlFor="settings-ai-role" className="block text-xs font-medium text-[#94A3B8]">
              {isBn ? 'ডিফল্ট AI ভূমিকা' : 'Default Assistant Role'}
            </label>
            <select
              id="settings-ai-role"
              value={settings.defaultRole ?? 'assistant'}
              onChange={(e) => onUpdateSettings({ defaultRole: e.target.value as AssistantRole })}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
            >
              <option value="friend">{isBn ? 'AI বন্ধু (Friend)' : 'AI Friend'}</option>
              <option value="assistant">{isBn ? 'ব্যক্তিগত সহকারী' : 'Personal Assistant'}</option>
              <option value="intelligent">{isBn ? 'বুদ্ধিমান বিশ্লেষক' : 'Intelligent AI'}</option>
            </select>
          </div>

          <div>
            <label htmlFor="settings-female-voice" className="block text-xs font-medium text-[#94A3B8]">
              {isBn ? 'নারী কণ্ঠ (Default Female Voice)' : 'Female Voice'}
            </label>
            <select
              id="settings-female-voice"
              value={settings.femaleVoice ?? 'Kore'}
              onChange={(e) => onUpdateSettings({ femaleVoice: e.target.value as FemaleVoiceId })}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
            >
              <option value="Kore">Kore ({isBn ? 'নম্র ও স্পষ্ট' : 'Warm & Clear'})</option>
              <option value="Zephyr">Zephyr ({isBn ? 'প্রাণবন্ত' : 'Bright & Natural'})</option>
            </select>
          </div>

          <div>
            <label htmlFor="settings-speech-lang" className="block text-xs font-medium text-[#94A3B8]">
              {isBn ? 'ভয়েস ভাষা' : 'Speech Language'}
            </label>
            <select
              id="settings-speech-lang"
              value={settings.preferredSpeechLang ?? 'bn'}
              onChange={(e) => onUpdateSettings({ preferredSpeechLang: e.target.value as SupportedChatLanguage })}
              className="mt-1.5 min-h-[42px] w-full rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
            >
              <option value="bn">বাংলা (Bengali)</option>
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="auto">{isBn ? 'স্বয়ংক্রিয়' : 'Auto'}</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="settings-voice-speed" className="block text-xs font-medium text-[#94A3B8]">
            {isBn
              ? `ভয়েস গতি: ${(settings.voiceSpeed ?? 1).toFixed(2)}x`
              : `Voice speed: ${(settings.voiceSpeed ?? 1).toFixed(2)}x`}
          </label>
          <input
            id="settings-voice-speed"
            type="range"
            min={0.75}
            max={1.5}
            step={0.05}
            value={settings.voiceSpeed ?? 1}
            onChange={(e) => onUpdateSettings({ voiceSpeed: Number(e.target.value) })}
            className="mt-2 w-full accent-[#10B981]"
          />
        </div>

        <div className="divide-y divide-[#1E2D45] border-t border-[#1E2D45]">
          {[
            {
              key: 'enableWebSearchByDefault' as const,
              titleBn: 'চ্যাটে ওয়েব সার্চ ডিফল্টভাবে চালু',
              titleEn: 'Enable Web Search by default',
              value: Boolean(settings.enableWebSearchByDefault),
            },
            {
              key: 'enableMemoryInjection' as const,
              titleBn: 'দীর্ঘমেয়াদী AI মেমোরি ব্যবহার',
              titleEn: 'Use Long-Term AI Memory in replies',
              value: settings.enableMemoryInjection !== false,
            },
            {
              key: 'autoSpeakReplies' as const,
              titleBn: 'AI উত্তর স্বয়ংক্রিয়ভাবে পড়ে শোনান',
              titleEn: 'Auto-speak AI text replies',
              value: Boolean(settings.autoSpeakReplies),
            },
          ].map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-4 py-3">
              <span className="text-sm text-[#E2E8F0]">{isBn ? item.titleBn : item.titleEn}</span>
              <button
                type="button"
                role="switch"
                aria-checked={item.value}
                onClick={() => onUpdateSettings({ [item.key]: !item.value })}
                className={`min-h-[38px] rounded-lg border px-4 text-xs font-semibold ${
                  item.value
                    ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399]'
                    : 'border-[#1E2D45] bg-[#151F30] text-[#94A3B8]'
                }`}
              >
                {item.value ? (isBn ? 'চালু' : 'On') : isBn ? 'বন্ধ' : 'Off'}
              </button>
            </div>
          ))}
        </div>

        {onNavigate && (
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('memory')}
              className="min-h-[40px] rounded-lg border border-[#1E2D45] bg-[#151F30] px-4 text-xs font-medium text-[#E2E8F0] hover:border-[#10B981]/60"
            >
              {isBn ? 'মেমোরি ম্যানেজার খুলুন' : 'Manage Memories'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('android-control')}
              className="min-h-[40px] rounded-lg border border-[#1E2D45] bg-[#151F30] px-4 text-xs font-medium text-[#E2E8F0] hover:border-[#10B981]/60"
            >
              {isBn ? 'মোবাইল কন্ট্রোল ও অটোমেশন' : 'Mobile Controls & Automation'}
            </button>
          </div>
        )}
      </section>

      {/* Language & General */}
      <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E2D45] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              {isBn ? 'ভাষা (Language)' : 'Language'}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              {isBn ? 'বাংলা ও ইংরেজি ইন্টারফেসের মধ্যে পরিবর্তন করুন।' : 'Switch between Bangla and English interfaces.'}
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-[#1E2D45] bg-[#070B12] p-1">
            <button
              type="button"
              onClick={() => onUpdateSettings({ language: 'bn' })}
              className={`min-h-[36px] rounded-md px-4 text-xs font-semibold transition-colors ${
                language === 'bn' ? 'bg-[#10B981] text-[#042F2E]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ language: 'en' })}
              className={`min-h-[36px] rounded-md px-4 text-xs font-semibold transition-colors ${
                language === 'en' ? 'bg-[#10B981] text-[#042F2E]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              English
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E2D45] pb-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              {isBn ? 'সার্চ হিস্ট্রি স্বয়ংক্রিয়ভাবে সংরক্ষণ' : 'Auto-save search history'}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              {isBn ? 'বন্ধ করলে কোনো নতুন সার্চ এই ডিভাইসে সংরক্ষিত হবে না।' : 'When off, new lookups will not be logged locally.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoSaveHistory}
            onClick={() => onUpdateSettings({ autoSaveHistory: !settings.autoSaveHistory })}
            className={`min-h-[40px] rounded-lg border px-4 text-xs font-semibold transition-colors ${
              settings.autoSaveHistory
                ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399]'
                : 'border-[#1E2D45] bg-[#151F30] text-[#94A3B8]'
            }`}
          >
            {settings.autoSaveHistory
              ? isBn ? 'চালু' : 'On'
              : isBn ? 'বন্ধ' : 'Off'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              {isBn ? 'পুনরাবৃত্ত কলার সতর্কতার সীমা' : 'Repeat caller alert threshold'}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              {isBn ? 'ব্ল্যাকলিস্টে কতবার রিপোর্ট হলে উচ্চ সতর্কতা দেখাবে।' : 'Minimum reports to trigger a repeat caller alert.'}
            </p>
          </div>
          <select
            value={settings.repeatCallerAlertThreshold}
            onChange={(e) =>
              onUpdateSettings({ repeatCallerAlertThreshold: Number(e.target.value) })
            }
            aria-label={isBn ? 'সতর্কতার সীমা' : 'Repeat caller threshold'}
            className="min-h-[40px] rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm font-mono text-[#F8FAFC] tabular-nums"
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
            <option value={5}>5</option>
          </select>
        </div>
      </section>

      {/* Smart Permission Manager */}
      <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              Smart Permission Manager
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              {isBn
                ? 'প্রয়োজন ছাড়া কোনো অনুমতি চাওয়া হয় না। Allow চাপার আগে বাংলায় ব্যাখ্যা দেখানো হবে।'
                : 'No permission is requested silently. Every request shows an explanation dialog first.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshPermissions}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1E2D45] bg-[#151F30] px-3 text-xs font-medium text-[#E2E8F0] hover:border-[#2F4361]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {isBn ? 'স্ট্যাটাস রিফ্রেশ' : 'Refresh'}
          </button>
        </div>

        <div className="divide-y divide-[#1E2D45] border-t border-[#1E2D45]">
          {ORDERED_PERMISSIONS.map((key) => {
            const def = PERMISSION_DEFINITIONS[key];
            const state = permissionStatuses[key];
            const st = statusLabel(state);
            return (
              <div
                key={key}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-semibold text-[#F8FAFC]">
                    {isBn ? def.titleBn : def.titleEn}
                  </p>
                  <p className="text-xs text-[#94A3B8]">
                    {isBn ? def.featureBn : def.featureEn}
                  </p>
                  <p className={`text-xs font-medium ${st.cls}`}>{st.text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRequestPermission(key)}
                  className="min-h-[40px] rounded-lg border border-[#1E2D45] bg-[#151F30] px-4 text-xs font-medium text-[#F8FAFC] hover:border-[#2F4361] whitespace-nowrap shrink-0"
                >
                  {state === 'granted'
                    ? isBn ? 'বিস্তারিত' : 'Details'
                    : isBn ? 'অনুমতি যাচাই' : 'Review / Request'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* PWA Install & Local Encrypted Vault */}
      <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E2D45] pb-5">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 h-5 w-5 text-[#10B981]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                {isBn ? 'হোম স্ক্রিনে PORAN AI ইনস্টল করুন (PWA)' : 'Install PORAN AI (PWA)'}
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {isInstalled
                  ? isBn
                    ? 'অ্যাপটি ইতিমধ্যেই ইনস্টল করা অবস্থায় চলছে।'
                    : 'Running in installed standalone mode.'
                  : isBn
                    ? 'Android ও Desktop-এ অ্যাপের মতো দ্রুত ও অফলাইন-সক্ষম ব্যবহারের জন্য ইনস্টল করুন।'
                    : 'Install to your home screen for quick launch and offline local lookup support.'}
              </p>
            </div>
          </div>
          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4ADE80]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {isBn ? 'ইনস্টলড' : 'Installed'}
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#10B981] px-4 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {isBn ? 'ইনস্টল করুন' : 'Install App'}
            </button>
          ) : isIOS ? (
            <button
              type="button"
              onClick={() => setShowIOSGuide((v) => !v)}
              className="min-h-[40px] rounded-lg border border-[#1E2D45] bg-[#151F30] px-4 text-xs font-medium text-[#F8FAFC]"
            >
              {isBn ? 'iPhone ইনস্টল নির্দেশিকা' : 'iOS Install Guide'}
            </button>
          ) : null}
        </div>

        {showIOSGuide && (
          <p className="text-xs leading-relaxed text-[#CBD5E1] border-b border-[#1E2D45] pb-4">
            {isBn
              ? 'Safari-এর Share বাটনে ট্যাপ করুন → Add to Home Screen বেছে নিন → Add চাপুন।'
              : 'Tap Share in Safari → select Add to Home Screen → tap Add.'}
          </p>
        )}

        {/* Encrypted Local Backup */}
        <div className="space-y-3 border-b border-[#1E2D45] pb-5">
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                {isBn ? 'এনক্রিপ্টেড লোকাল ব্যাকআপ (AES-256-GCM)' : 'Encrypted local backup (AES-256-GCM)'}
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {isBn
                  ? 'Contacts, ব্ল্যাকলিস্ট ও সার্চ হিস্ট্রি আপনার পাসফ্রেজ দিয়ে ব্রাউজারেই এনক্রিপ্ট করে ডাউনলোড করুন।'
                  : 'Encrypt your local contacts, blacklist, and history in-browser with a passphrase.'}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="password"
              value={backupPassphrase}
              onChange={(e) => setBackupPassphrase(e.target.value)}
              placeholder={isBn ? 'ব্যাকআপ পাসফ্রেজ (কমপক্ষে ৬ অক্ষর)' : 'Backup passphrase (min 6 chars)'}
              className="min-h-[44px] flex-1 rounded-lg border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#2F4361] bg-[#151F30] px-4 text-sm font-medium text-[#F8FAFC] hover:bg-[#1E2A3F] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {isBn ? 'এনক্রিপ্টেড এক্সপোর্ট' : 'Export encrypted'}
            </button>
          </div>
          {backupMsg && <p className="text-xs text-[#94A3B8]">{backupMsg}</p>}
        </div>

        {/* Wipe Local Data */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F87171]">
              {isBn ? 'সব স্থানীয় ডেটা মুছে ফেলুন' : 'Wipe all local data'}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              {isBn
                ? 'Contacts, ব্ল্যাকলিস্ট, হিস্ট্রি ও WhatsApp নোট স্থায়ীভাবে মুছে যাবে।'
                : 'Permanently removes local contacts, blacklist, history, and WhatsApp notes.'}
            </p>
          </div>
          {confirmWipe ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onWipeAllData();
                  setConfirmWipe(false);
                }}
                className="min-h-[40px] rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                {isBn ? 'হ্যাঁ, সব মুছুন' : 'Confirm wipe'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="min-h-[40px] rounded-lg border border-[#1E2D45] px-3 text-xs text-[#CBD5E1]"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#DC2626]/40 bg-transparent px-4 text-xs font-semibold text-[#F87171] hover:bg-[#DC2626]/10"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'ডেটা মুছুন' : 'Wipe data'}
            </button>
          )}
        </div>
      </section>

      {/* About & Honest Platform Scope */}
      <footer className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 space-y-2 text-xs leading-relaxed text-[#94A3B8]">
        <div className="flex items-center gap-2 text-[#F8FAFC] font-semibold">
          <Shield className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
          <span>PORAN AI · v2.0.0 · PORAN STUDIO</span>
        </div>
        <p>
          {isBn
            ? 'এই সংস্করণটি ওয়েব/PWA, সুরক্ষিত সার্ভার-ভিত্তিক Gemini API এবং ঐচ্ছিক Google-ভেরিফায়েড Firebase Firestore সিঙ্কে চলে। আপনি অনুমতি না দিলে কোনো তথ্য ক্লাউডে আপলোড হয় না। WhatsApp/IMO অ্যাকাউন্ট স্ট্যাটাস ও Facebook-এর ব্যক্তিগত ডেটাবেসে অননুমোদিত প্রবেশ কখনো করা হয় না।'
            : 'Built as an installable Web/PWA with a secure server-side Gemini API backend and optional Google-verified Firebase Firestore sync. Nothing uploads to the cloud without your explicit action. Unauthorized scraping of WhatsApp, IMO, or Facebook private databases is strictly excluded.'}
        </p>
      </footer>
    </div>
  );
}
