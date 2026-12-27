import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  Bot,
  Brain,
  Code2,
  FileImage,
  History,
  Home,
  MessageSquare,
  Mic,
  Phone,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserSearch,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  BlacklistEntry,
  Conversation,
  LocalContact,
  MemoryItem,
  NavView,
  PrivacyVaultSettings,
  ReminderItem,
  SearchHistoryItem,
  WhatsAppObservation,
} from './types';
import { NAV_ITEMS, PERMISSION_DEFINITIONS } from './utils/i18n';
import {
  createId,
  encryptJsonWithPassphrase,
  loadBlacklist,
  loadContacts,
  loadHistory,
  loadSettings,
  loadWhatsAppObservations,
  saveBlacklist,
  saveContacts,
  saveHistory,
  saveSettings,
  saveWhatsAppObservations,
  wipeAllLocalData,
} from './utils/storage';
import {
  loadActiveConversationId,
  loadConversations,
  loadMemories,
  loadReminders,
  saveActiveConversationId,
  saveConversations,
  saveMemories,
  saveReminders,
  wipeAssistantStorage,
} from './utils/assistantStorage';
import { usePermissions } from './hooks/usePermissions';
import { useFirebaseControl } from './hooks/useFirebaseControl';
import type { PullResult } from './services/firebaseSync';
import { PermissionPopup } from './components/PermissionPopup';
import { LiveCameraModal } from './components/LiveCameraModal';
import type { UploadedImageAsset } from './components/ImageUploadField';
import { AssistantView } from './components/views/AssistantView';
import { VoiceView } from './components/views/VoiceView';
import { ToolsView } from './components/views/ToolsView';
import { StudioView } from './components/views/StudioView';
import { MemoryView } from './components/views/MemoryView';
import { RemindersView } from './components/views/RemindersView';
import { AndroidControlView } from './components/views/AndroidControlView';
import { ConversationsHistoryView } from './components/views/ConversationsHistoryView';
import { PhoneSearchView } from './components/views/PhoneSearchView';
import { WhatsAppView } from './components/views/WhatsAppView';
import { ImoView } from './components/views/ImoView';
import { FacebookView } from './components/views/FacebookView';
import { ScamView } from './components/views/ScamView';
import { CallerProtectionView } from './components/views/CallerProtectionView';
import { BlacklistView } from './components/views/BlacklistView';
import { SettingsView } from './components/views/SettingsView';

const EMBLEM_SRC = '/src/assets/images/poran_logo_v2_1798343819766.jpg';

const NAV_ICONS: Record<NavView, typeof Bot> = {
  assistant: Home,
  voice: Mic,
  tools: Wrench,
  studio: FileImage,
  memory: Brain,
  coding: Code2,
  reminders: Bell,
  'android-control': Smartphone,
  history: History,
  settings: Settings,
  'phone-search': Phone,
  whatsapp: MessageSquare,
  imo: Smartphone,
  facebook: UserSearch,
  scam: ShieldAlert,
  caller: ShieldCheck,
  blacklist: Ban,
};

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('assistant');
  const [emblemFailed, setEmblemFailed] = useState(false);

  const [settings, setSettings] = useState<PrivacyVaultSettings>(() => loadSettings());
  const [contacts, setContacts] = useState<LocalContact[]>(() => loadContacts());
  const [blacklist, setBlacklist] = useState<BlacklistEntry[]>(() => loadBlacklist());
  const [history, setHistory] = useState<SearchHistoryItem[]>(() => loadHistory());
  const [waObservations, setWaObservations] = useState<WhatsAppObservation[]>(() =>
    loadWhatsAppObservations()
  );
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() =>
    loadActiveConversationId()
  );
  const [memories, setMemories] = useState<MemoryItem[]>(() => loadMemories());
  const [reminders, setReminders] = useState<ReminderItem[]>(() => loadReminders());
  const [sharedPhone, setSharedPhone] = useState('');

  const [cameraModalState, setCameraModalState] = useState<{
    open: boolean;
    onCapture: ((asset: UploadedImageAsset) => void) | null;
  }>({ open: false, onCapture: null });

  const permissions = usePermissions();
  const language: AppLanguage = settings.language;
  const isBn = language === 'bn';

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveContacts(contacts);
  }, [contacts]);

  useEffect(() => {
    saveBlacklist(blacklist);
  }, [blacklist]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveWhatsAppObservations(waObservations);
  }, [waObservations]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveActiveConversationId(activeConversationId);
  }, [activeConversationId]);

  useEffect(() => {
    saveMemories(memories);
  }, [memories]);

  useEffect(() => {
    saveReminders(reminders);
  }, [reminders]);

  useEffect(() => {
    if (!permissions.feedback) return;
    const timer = window.setTimeout(() => permissions.clearFeedback(), 5000);
    return () => window.clearTimeout(timer);
  }, [permissions.feedback, permissions.clearFeedback]);

  const handleNavigate = useCallback((view: NavView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<PrivacyVaultSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const firebaseControl = useFirebaseControl(settings, handleUpdateSettings);

  const handleMergeCloudData = useCallback((result: PullResult) => {
    if (result.contacts) {
      const incomingContacts = result.contacts;
      setContacts((prev) => {
        const byPhone = new Map(prev.map((c) => [c.e164, c]));
        for (const item of incomingContacts) {
          if (item.e164) byPhone.set(item.e164, item);
        }
        return Array.from(byPhone.values());
      });
    }
    if (result.blacklist) {
      const incomingBlacklist = result.blacklist;
      setBlacklist((prev) => {
        const byPhone = new Map(prev.map((b) => [b.e164, b]));
        for (const item of incomingBlacklist) {
          if (!item.e164) continue;
          const existing = byPhone.get(item.e164);
          if (!existing || item.updatedAt >= existing.updatedAt) {
            byPhone.set(item.e164, {
              ...item,
              reportCount: Math.max(existing?.reportCount ?? 1, item.reportCount),
            });
          }
        }
        return Array.from(byPhone.values());
      });
    }
    if (result.history) {
      const incomingHistory = result.history;
      setHistory((prev) => {
        const byId = new Map(prev.map((h) => [h.id, h]));
        for (const item of incomingHistory) {
          byId.set(item.id, item);
        }
        return Array.from(byId.values())
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 200);
      });
    }
  }, []);

  const handleSaveConversation = useCallback((conv: Conversation) => {
    setActiveConversationId(conv.id);
    setConversations((prev) => {
      const rest = prev.filter((c) => c.id !== conv.id);
      return [conv, ...rest].slice(0, 60);
    });
  }, []);

  const handleNewConversation = useCallback(() => {
    const now = new Date().toISOString();
    const fresh: Conversation = {
      id: createId('conv'),
      title: language === 'bn' ? 'নতুন চ্যাট' : 'New Chat',
      category: 'general',
      role: settings.defaultRole ?? 'assistant',
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    setConversations((prev) => [fresh, ...prev]);
    setActiveConversationId(fresh.id);
    setActiveView('assistant');
  }, [language, settings.defaultRole]);

  const handleRenameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title, updatedAt: new Date().toISOString() } : c))
    );
  }, []);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
    },
    [activeConversationId]
  );

  const handleAddQuickMemory = useCallback((content: string) => {
    const now = new Date().toISOString();
    const item: MemoryItem = {
      id: createId('mem'),
      category: 'note',
      content: content.trim().slice(0, 600),
      tags: ['saved-from-chat'],
      createdAt: now,
      updatedAt: now,
    };
    setMemories((prev) => [item, ...prev]);
  }, []);

  const handleRecordHistory = useCallback(
    (entry: Omit<SearchHistoryItem, 'id' | 'createdAt'>) => {
      if (!settings.autoSaveHistory) return;
      const item: SearchHistoryItem = {
        ...entry,
        id: createId('hst'),
        createdAt: new Date().toISOString(),
      };
      setHistory((prev) => [item, ...prev].slice(0, 200));
    },
    [settings.autoSaveHistory]
  );

  const handleAddBlacklist = useCallback(
    (entry: {
      e164: string;
      displayPhone: string;
      label: string;
      reason: string;
      category: BlacklistEntry['category'];
    }) => {
      const now = new Date().toISOString();
      setBlacklist((prev) => {
        const existing = prev.find((b) => b.e164 === entry.e164);
        if (existing) {
          return prev.map((b) =>
            b.e164 === entry.e164
              ? {
                  ...b,
                  label: entry.label || b.label,
                  reason: entry.reason || b.reason,
                  category: entry.category,
                  reportCount: b.reportCount + 1,
                  updatedAt: now,
                }
              : b
          );
        }
        return [
          {
            id: createId('blk'),
            e164: entry.e164,
            displayPhone: entry.displayPhone,
            label: entry.label,
            reason: entry.reason,
            category: entry.category,
            reportCount: 1,
            createdAt: now,
            updatedAt: now,
          },
          ...prev,
        ];
      });
    },
    []
  );

  const handleIncrementBlacklistReport = useCallback((id: string) => {
    const now = new Date().toISOString();
    setBlacklist((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, reportCount: b.reportCount + 1, updatedAt: now } : b
      )
    );
  }, []);

  const handleRemoveBlacklist = useCallback((id: string) => {
    setBlacklist((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const handleAddContacts = useCallback((items: LocalContact[]) => {
    setContacts((prev) => {
      const byPhone = new Map(prev.map((c) => [c.e164, c]));
      for (const item of items) {
        byPhone.set(item.e164, item);
      }
      return Array.from(byPhone.values());
    });
  }, []);

  const handleDeleteContact = useCallback((id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleSaveWhatsAppObservation = useCallback((obs: WhatsAppObservation) => {
    setWaObservations((prev) => {
      const filtered = prev.filter((item) => item.e164 !== obs.e164);
      return [obs, ...filtered];
    });
  }, []);

  const handleExportEncryptedBackup = useCallback(
    async (passphrase: string) => {
      const payload = {
        app: 'PORAN AI',
        version: '2.0.0',
        exportedAt: new Date().toISOString(),
        contacts,
        blacklist,
        history,
        whatsappObservations: waObservations,
        conversations,
        memories,
        reminders,
      };
      const encrypted = await encryptJsonWithPassphrase(payload, passphrase);
      const blob = new Blob([encrypted], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `poran-ai-vault-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
    [blacklist, contacts, conversations, history, memories, reminders, waObservations]
  );

  const handleWipeAllData = useCallback(() => {
    wipeAllLocalData();
    wipeAssistantStorage();
    setContacts([]);
    setBlacklist([]);
    setHistory([]);
    setWaObservations([]);
    setConversations([]);
    setActiveConversationId(null);
    setMemories([]);
    setReminders([]);
    setSharedPhone('');
  }, []);

  const handleOpenCamera = useCallback((callback: (asset: UploadedImageAsset) => void) => {
    setCameraModalState({ open: true, onCapture: callback });
  }, []);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? conversations[0] ?? null;

  const activeNavMeta = NAV_ITEMS.find((item) => item.key === activeView) ?? NAV_ITEMS[0];
  const coreNav = NAV_ITEMS.filter((item) => item.group === 'core');
  const securityNav = NAV_ITEMS.filter((item) => item.group === 'security');

  const feedbackBannerText = () => {
    if (!permissions.feedback) return null;
    const def = PERMISSION_DEFINITIONS[permissions.feedback.key];
    if (!def) return null;
    if (permissions.feedback.message === 'granted') {
      return isBn ? `${def.titleBn} চালু হয়েছে।` : `${def.titleEn} granted.`;
    }
    if (permissions.feedback.message === 'android_only' || permissions.feedback.message === 'unsupported') {
      return isBn ? def.fallbackBn : def.fallbackEn;
    }
    return isBn
      ? `অনুমতি বাতিল হয়েছে — বিকল্প: ${def.fallbackBn}`
      : `Permission declined — alternative: ${def.fallbackEn}`;
  };

  const renderMainView = () => {
    switch (activeView) {
      case 'assistant':
        return (
          <AssistantView
            language={language}
            activeConversation={activeConversation}
            model={settings.defaultModel ?? 'gemini-helium'}
            defaultRole={settings.defaultRole ?? 'assistant'}
            femaleVoice={settings.femaleVoice ?? 'Kore'}
            voiceSpeed={settings.voiceSpeed ?? 1}
            speechLang={settings.preferredSpeechLang ?? 'bn'}
            webSearchDefault={Boolean(settings.enableWebSearchByDefault)}
            enableMemoryInjection={settings.enableMemoryInjection !== false}
            autoSpeakReplies={Boolean(settings.autoSpeakReplies)}
            memories={memories}
            contactsCount={contacts.length}
            blacklistCount={blacklist.length}
            onSaveConversation={handleSaveConversation}
            onNewConversation={handleNewConversation}
            onAddMemory={handleAddQuickMemory}
            onNavigate={handleNavigate}
            onRequestPermission={permissions.requestPermission}
          />
        );
      case 'voice':
        return (
          <VoiceView
            language={language}
            model={settings.defaultModel ?? 'gemini-helium'}
            role={settings.defaultRole ?? 'assistant'}
            voice={settings.femaleVoice ?? 'Kore'}
            voiceSpeed={settings.voiceSpeed ?? 1}
            speechLang={settings.preferredSpeechLang ?? 'bn'}
            enableMemoryInjection={settings.enableMemoryInjection !== false}
            memories={memories}
            onChangeVoice={(v) => handleUpdateSettings({ femaleVoice: v })}
            onChangeSpeed={(s) => handleUpdateSettings({ voiceSpeed: s })}
            onChangeSpeechLang={(l) => handleUpdateSettings({ preferredSpeechLang: l })}
            onRequestPermission={permissions.requestPermission}
          />
        );
      case 'tools':
      case 'coding':
        return (
          <ToolsView
            language={language}
            model={settings.defaultModel ?? 'gemini-helium'}
            onNavigate={handleNavigate}
          />
        );
      case 'studio':
        return (
          <StudioView
            language={language}
            model={settings.defaultModel ?? 'gemini-helium'}
            onOpenCamera={handleOpenCamera}
          />
        );
      case 'memory':
        return (
          <MemoryView
            language={language}
            memories={memories}
            enableInjection={settings.enableMemoryInjection !== false}
            onToggleInjection={(next) => handleUpdateSettings({ enableMemoryInjection: next })}
            onSaveMemories={setMemories}
          />
        );
      case 'reminders':
        return (
          <RemindersView
            language={language}
            reminders={reminders}
            onSaveReminders={setReminders}
            onRequestPermission={(k) => permissions.requestPermission(k)}
          />
        );
      case 'android-control':
        return <AndroidControlView language={language} />;
      case 'history':
        return (
          <ConversationsHistoryView
            language={language}
            conversations={conversations}
            activeConversationId={activeConversation?.id ?? null}
            searchHistory={history}
            onSelectConversation={(id) => {
              setActiveConversationId(id);
              handleNavigate('assistant');
            }}
            onNewConversation={handleNewConversation}
            onRenameConversation={handleRenameConversation}
            onDeleteConversation={handleDeleteConversation}
            onDeleteSearchItem={(id) => setHistory((prev) => prev.filter((i) => i.id !== id))}
            onClearSearchHistory={() => setHistory([])}
          />
        );
      case 'phone-search':
        return (
          <PhoneSearchView
            language={language}
            contacts={contacts}
            blacklist={blacklist}
            onRecordHistory={handleRecordHistory}
            onAddBlacklist={handleAddBlacklist}
            onJumpToChecker={(view, phone) => {
              setSharedPhone(phone);
              handleNavigate(view);
            }}
            onRequestPermission={permissions.requestPermission}
            sharedPhone={sharedPhone}
            onSharedPhoneChange={setSharedPhone}
          />
        );
      case 'whatsapp':
        return (
          <WhatsAppView
            language={language}
            sharedPhone={sharedPhone}
            onSharedPhoneChange={setSharedPhone}
            observations={waObservations}
            onSaveObservation={handleSaveWhatsAppObservation}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'imo':
        return (
          <ImoView
            language={language}
            sharedPhone={sharedPhone}
            onSharedPhoneChange={setSharedPhone}
            onRecordHistory={handleRecordHistory}
          />
        );
      case 'facebook':
        return (
          <FacebookView
            language={language}
            onRecordHistory={handleRecordHistory}
            onRequestPermission={permissions.requestPermission}
            onOpenCamera={handleOpenCamera}
          />
        );
      case 'scam':
        return (
          <ScamView
            language={language}
            onRecordHistory={handleRecordHistory}
            onRequestPermission={permissions.requestPermission}
            onOpenCamera={handleOpenCamera}
            onHighRiskAlert={(title, body) => {
              permissions.triggerLocalNotification(title, body);
            }}
          />
        );
      case 'caller':
        return (
          <CallerProtectionView
            language={language}
            contacts={contacts}
            blacklist={blacklist}
            repeatAlertThreshold={settings.repeatCallerAlertThreshold}
            onAddContacts={handleAddContacts}
            onDeleteContact={handleDeleteContact}
            onRecordHistory={handleRecordHistory}
            onRequestPermission={permissions.requestPermission}
          />
        );
      case 'blacklist':
        return (
          <BlacklistView
            language={language}
            entries={blacklist}
            onAdd={handleAddBlacklist}
            onIncrementReport={handleIncrementBlacklistReport}
            onRemove={handleRemoveBlacklist}
          />
        );
      case 'settings':
        return (
          <SettingsView
            language={language}
            settings={settings}
            permissionStatuses={permissions.statuses}
            firebaseControl={firebaseControl}
            contacts={contacts}
            blacklist={blacklist}
            history={history}
            onMergeCloudData={handleMergeCloudData}
            onUpdateSettings={handleUpdateSettings}
            onRequestPermission={(key) => permissions.requestPermission(key)}
            onRefreshPermissions={permissions.refreshStatuses}
            onExportEncryptedBackup={handleExportEncryptedBackup}
            onWipeAllData={handleWipeAllData}
            onNavigate={handleNavigate}
          />
        );
    }
  };

  // Requested 5-tab mobile bottom navigation: Home, Voice, Tools, History, Settings
  const mobileTabs: NavView[] = ['assistant', 'voice', 'tools', 'history', 'settings'];

  return (
    <div className="min-h-screen bg-[#070B12] text-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#1E2D45] lg:bg-[#0A101B] lg:sticky lg:top-0 lg:h-screen">
        <div className="flex h-16 items-center gap-3 px-5 border-b border-[#1E2D45]">
          {!emblemFailed ? (
            <img
              src={EMBLEM_SRC}
              alt="PORAN AI logo"
              referrerPolicy="no-referrer"
              onError={() => setEmblemFailed(true)}
              className="h-8 w-8 rounded-lg object-cover shrink-0"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981] shrink-0">
              <ShieldCheck className="h-4 w-4 text-white" aria-hidden="true" />
            </div>
          )}
          <span className="font-display text-base font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap">
            PORAN AI
          </span>
        </div>

        <nav
          className="flex-1 overflow-y-auto px-3 py-3 space-y-4 scrollbar-subtle"
          aria-label={isBn ? 'প্রধান মেনু' : 'Primary navigation'}
        >
          <div className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold text-[#64748B]">
              {isBn ? 'ব্যক্তিগত AI' : 'Personal AI'}
            </p>
            {coreNav.map((item) => {
              const Icon = NAV_ICONS[item.key];
              const isActive = activeView === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNavigate(item.key)}
                  className={`flex min-h-[40px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30'
                      : 'text-[#94A3B8] hover:bg-[#151F30] hover:text-[#F8FAFC]'
                  }`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{isBn ? item.labelBn : item.labelEn}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-0.5 border-t border-[#1E2D45] pt-3">
            <p className="px-3 pb-1 text-[11px] font-semibold text-[#64748B]">
              {isBn ? 'নিরাপত্তা সুইট' : 'Security Suite'}
            </p>
            {securityNav.map((item) => {
              const Icon = NAV_ICONS[item.key];
              const isActive = activeView === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNavigate(item.key)}
                  className={`flex min-h-[38px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30'
                      : 'text-[#94A3B8] hover:bg-[#151F30] hover:text-[#F8FAFC]'
                  }`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{isBn ? item.labelBn : item.labelEn}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-[#1E2D45] px-5 py-3.5">
          <p className="text-xs font-medium text-[#64748B]">PORAN STUDIO</p>
          <p className="mt-0.5 font-mono text-[11px] text-[#475569]">v2.0.0</p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[52px] lg:h-16 items-center justify-between gap-4 border-b border-[#1E2D45] bg-[#070B12]/95 px-4 backdrop-blur-md lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => handleNavigate('assistant')}
              className="flex lg:hidden items-center gap-2 shrink-0"
              aria-label="PORAN AI Home"
            >
              {!emblemFailed ? (
                <img
                  src={EMBLEM_SRC}
                  alt="PORAN AI"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemFailed(true)}
                  className="h-7 w-7 rounded-md object-cover"
                />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#10B981]">
                  <ShieldCheck className="h-4 w-4 text-white" />
                </div>
              )}
            </button>
            <span className="font-display text-sm font-semibold text-[#F8FAFC] truncate lg:text-base whitespace-nowrap">
              {isBn ? activeNavMeta.labelBn : activeNavMeta.labelEn}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({ language: language === 'bn' ? 'en' : 'bn' })
              }
              className="min-h-[36px] rounded-lg border border-[#1E2D45] bg-[#0F1623] px-3 text-xs font-semibold text-[#E2E8F0] transition-colors hover:border-[#2F4361] hover:text-white whitespace-nowrap shrink-0"
              aria-label={isBn ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
            >
              {isBn ? 'EN' : 'বাংলা'}
            </button>
          </div>
        </header>

        {permissions.revokedAlert && (
          <div className="border-b border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-3 lg:px-8">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
              <p className="text-xs text-[#FCA5A5]">
                {isBn
                  ? `অনুমতি বাতিল শনাক্ত হয়েছে: ${PERMISSION_DEFINITIONS[permissions.revokedAlert]?.titleBn}`
                  : `Permission revoked: ${PERMISSION_DEFINITIONS[permissions.revokedAlert]?.titleEn}`}
              </p>
              <button
                type="button"
                onClick={permissions.dismissRevokedAlert}
                className="text-xs font-medium text-white underline whitespace-nowrap shrink-0"
              >
                {isBn ? 'বুঝেছি' : 'Dismiss'}
              </button>
            </div>
          </div>
        )}

        {permissions.feedback && (
          <div className="border-b border-[#1E2D45] bg-[#0F1623] px-4 py-2.5 lg:px-8">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
              <p className="text-xs text-[#CBD5E1]">{feedbackBannerText()}</p>
              <button
                type="button"
                onClick={permissions.clearFeedback}
                className="text-xs text-[#64748B] hover:text-white"
                aria-label={isBn ? 'বার্তা বন্ধ করুন' : 'Dismiss notice'}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {!permissions.isOnline && (
          <div className="border-b border-[#D97706]/40 bg-[#D97706]/10 px-4 py-2 lg:px-8">
            <div className="mx-auto flex max-w-5xl items-center gap-2 text-xs text-[#FCD34D]">
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isBn
                  ? 'অফলাইন মোড — মেমোরি, চ্যাট হিস্ট্রি, ক্যালকুলেটর, Contacts ও Blacklist স্থানীয়ভাবে কাজ করছে।'
                  : 'Offline Mode — memories, chat history, calculator, Contacts, and Blacklist remain available.'}
              </span>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 lg:px-8 lg:py-8 lg:pb-12">
          {renderMainView()}
        </main>
      </div>

      {/* 5-Tab Mobile Bottom Navigation: Home, Voice, Tools, History, Settings */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 grid h-[60px] grid-cols-5 items-center border-t border-[#1E2D45] bg-[#0A101B]/95 backdrop-blur-md lg:hidden safe-pb"
        aria-label={isBn ? 'মোবাইল নেভিগেশন' : 'Mobile navigation'}
      >
        {mobileTabs.map((key) => {
          const item = NAV_ITEMS.find((n) => n.key === key)!;
          const Icon = NAV_ICONS[key];
          const isActive =
            activeView === key ||
            (key === 'tools' && !mobileTabs.includes(activeView));
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleNavigate(key)}
              className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-[#34D399]' : 'text-[#94A3B8]'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] font-medium leading-none">
                {isBn ? item.shortBn : item.shortEn}
              </span>
            </button>
          );
        })}
      </nav>

      <PermissionPopup
        permissionKey={permissions.activeRequest?.key ?? null}
        language={language}
        onAllow={permissions.approveActiveRequest}
        onCancel={permissions.cancelActiveRequest}
      />

      <LiveCameraModal
        open={cameraModalState.open}
        language={language}
        onCapture={(asset) => {
          cameraModalState.onCapture?.(asset);
        }}
        onClose={() => setCameraModalState({ open: false, onCapture: null })}
      />
    </div>
  );
}
