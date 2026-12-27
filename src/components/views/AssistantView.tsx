import { FormEvent, useRef, useState } from 'react';
import {
  ArrowRight,
  Brain,
  Check,
  Copy,
  ExternalLink,
  FileImage,
  FileText,
  Globe,
  Loader2,
  Mic,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Edit3,
} from 'lucide-react';
import type {
  AIModelId,
  AppLanguage,
  AssistantRole,
  ChatMessage,
  Conversation,
  FemaleVoiceId,
  MemoryItem,
  NavView,
  PermissionKey,
  PreparedAttachment,
  SourceCitation,
  SupportedChatLanguage,
} from '../../types';
import { createId } from '../../utils/storage';
import { prepareFileAttachment, SUPPORTED_FILE_ACCEPT } from '../../utils/fileReader';
import { formatMemoriesForPrompt, isDuplicateMemory, retrieveRelevantMemories } from '../../utils/memory';
import { useVoicePlayer } from '../../hooks/useVoicePlayer';

interface AssistantViewProps {
  language: AppLanguage;
  activeConversation: Conversation | null;
  model: AIModelId;
  defaultRole: AssistantRole;
  femaleVoice: FemaleVoiceId;
  voiceSpeed: number;
  speechLang: SupportedChatLanguage;
  webSearchDefault: boolean;
  enableMemoryInjection: boolean;
  autoSpeakReplies: boolean;
  memories: MemoryItem[];
  contactsCount: number;
  blacklistCount: number;
  onSaveConversation: (conv: Conversation) => void;
  onNewConversation: () => void;
  onAddMemory: (content: string) => void;
  onNavigate: (view: NavView) => void;
  onRequestPermission: (
    key: PermissionKey,
    callbacks?: { onGranted?: () => void; onDenied?: () => void }
  ) => void;
}

const BANNER_SRC = '/src/assets/images/poran_hero_surface_v2_1798343821035.jpg';
const LOGO_SRC = '/src/assets/images/poran_logo_v2_1798343819766.jpg';

export function AssistantView({
  language,
  activeConversation,
  model,
  defaultRole,
  femaleVoice,
  voiceSpeed,
  speechLang,
  webSearchDefault,
  enableMemoryInjection,
  autoSpeakReplies,
  memories,
  contactsCount,
  blacklistCount,
  onSaveConversation,
  onNewConversation,
  onAddMemory,
  onNavigate,
  onRequestPermission,
}: AssistantViewProps) {
  const isBn = language === 'bn';
  const [role, setRole] = useState<AssistantRole>(activeConversation?.role ?? defaultRole);
  const [useWebSearch, setUseWebSearch] = useState<boolean>(webSearchDefault);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<PreparedAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedMemId, setSavedMemId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const player = useVoicePlayer({
    language,
    voice: femaleVoice,
    speed: voiceSpeed,
    speechLang,
  });

  const messages = activeConversation?.messages ?? [];

  const quickPrompts = isBn
    ? [
        'আজকের একটি কাজের পরিকল্পনা সাজিয়ে দাও',
        'বিকাশ থেকে OTP চাইলে কী করব?',
        'Android Gradle এরর কীভাবে সহজে বুঝব?',
      ]
    : [
        'Plan my focused tasks for today',
        'Someone asked for my bKash OTP — what should I do?',
        'Explain how to debug Android Gradle errors',
      ];

  const handleAttachFiles = async (list: FileList | null) => {
    if (!list) return;
    setFileError(null);
    const slice = Array.from(list).slice(0, Math.max(0, 3 - attachments.length));
    for (const file of slice) {
      try {
        const prepared = await prepareFileAttachment(file, isBn);
        setAttachments((prev) => [...prev, prepared].slice(0, 3));
      } catch (err) {
        setFileError(err instanceof Error ? err.message : 'File error');
      }
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const commitMessages = (
    nextMsgs: ChatMessage[],
    overrideRole?: AssistantRole,
    titleSeed?: string
  ) => {
    const now = new Date().toISOString();
    const firstUser = nextMsgs.find((m) => m.role === 'user')?.text ?? '';
    const title =
      activeConversation?.title && activeConversation.title !== 'New Chat' && activeConversation.title !== 'নতুন চ্যাট'
        ? activeConversation.title
        : (titleSeed || firstUser || (isBn ? 'নতুন চ্যাট' : 'New Chat')).slice(0, 48);

    const conv: Conversation = activeConversation
      ? {
          ...activeConversation,
          title,
          role: overrideRole ?? role,
          messages: nextMsgs,
          updatedAt: now,
        }
      : {
          id: createId('conv'),
          title,
          category: 'general',
          role: overrideRole ?? role,
          messages: nextMsgs,
          createdAt: now,
          updatedAt: now,
        };
    onSaveConversation(conv);
  };

  const sendMessage = async (
    rawText: string,
    opts?: { baseMessages?: ChatMessage[]; attachmentsOverride?: PreparedAttachment[] }
  ) => {
    const trimmed = rawText.trim();
    const activeAtts = opts?.attachmentsOverride ?? attachments;
    if ((!trimmed && activeAtts.length === 0) || loading) return;

    const baseHistory = opts?.baseMessages ?? messages;
    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      text: trimmed || (isBn ? 'সংযুক্ত ফাইলটি বিশ্লেষণ করো।' : 'Analyze the attached file(s).'),
      createdAt: new Date().toISOString(),
      attachments: activeAtts.map((a) => ({
        id: a.id,
        name: a.name,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
        kind: a.kind,
        previewDataUrl: a.previewDataUrl,
      })),
    };

    const nextMessages = [...baseHistory, userMsg];
    commitMessages(nextMessages, role, userMsg.text);
    setInput('');
    if (!opts?.attachmentsOverride) setAttachments([]);
    setFileError(null);
    setLoading(true);

    try {
      const relevantMemories = enableMemoryInjection
        ? formatMemoriesForPrompt(retrieveRelevantMemories(memories, userMsg.text, 6))
        : '';

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.text,
          language,
          model,
          assistantRole: role,
          useWebSearch,
          memoriesText: relevantMemories,
          history: baseHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
          attachments: activeAtts.map((a) => ({
            name: a.name,
            kind: a.kind,
            mimeType: a.mimeType,
            dataBase64: a.dataBase64,
            extractedText: a.extractedText,
          })),
        }),
      });

      const data = (await response.json()) as {
        reply?: string;
        error?: string;
        sources?: SourceCitation[];
        usedSearch?: boolean;
        searchUnavailableNote?: string;
        model?: AIModelId;
      };

      const aiMsg: ChatMessage =
        !response.ok || !data.reply
          ? {
              id: createId('msg'),
              role: 'assistant',
              text:
                data.error ||
                (isBn
                  ? 'এই মুহূর্তে AI থেকে উত্তর পাওয়া যায়নি।'
                  : 'Could not get a response from AI right now.'),
              createdAt: new Date().toISOString(),
              error: true,
            }
          : {
              id: createId('msg'),
              role: 'assistant',
              text: data.reply,
              createdAt: new Date().toISOString(),
              sources: Array.isArray(data.sources) ? data.sources : undefined,
              usedSearch: Boolean(data.usedSearch),
              searchUnavailableNote: data.searchUnavailableNote,
              model: data.model ?? model,
              assistantRole: role,
            };

      commitMessages([...nextMessages, aiMsg], role, userMsg.text);

      if (autoSpeakReplies && !aiMsg.error) {
        void player.speak(aiMsg.id, aiMsg.text);
      }
    } catch {
      const errMsg: ChatMessage = {
        id: createId('msg'),
        role: 'assistant',
        text: isBn
          ? 'সার্ভারের সাথে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।'
          : 'Unable to reach the server. Please check your internet connection.',
        createdAt: new Date().toISOString(),
        error: true,
      };
      commitMessages([...nextMessages, errMsg], role, userMsg.text);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleRegenerate = (assistantMsgIndex: number) => {
    if (loading) return;
    const prevUserIndex = assistantMsgIndex - 1;
    if (prevUserIndex < 0 || messages[prevUserIndex]?.role !== 'user') return;
    const userPrompt = messages[prevUserIndex].text;
    const baseWithoutPair = messages.slice(0, prevUserIndex);
    void sendMessage(userPrompt, { baseMessages: baseWithoutPair, attachmentsOverride: [] });
  };

  const handleDeleteMsg = (id: string) => {
    commitMessages(messages.filter((m) => m.id !== id));
  };

  const handleEditSave = (id: string) => {
    const idx = messages.findIndex((m) => m.id === id);
    if (idx < 0 || !editDraft.trim()) {
      setEditingMsgId(null);
      return;
    }
    const baseBefore = messages.slice(0, idx);
    setEditingMsgId(null);
    void sendMessage(editDraft.trim(), { baseMessages: baseBefore, attachmentsOverride: [] });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleSaveMemory = (id: string, text: string) => {
    if (isDuplicateMemory(memories, text)) {
      setSavedMemId(id);
      window.setTimeout(() => setSavedMemId(null), 1800);
      return;
    }
    onAddMemory(text.slice(0, 400));
    setSavedMemId(id);
    window.setTimeout(() => setSavedMemId(null), 1800);
  };

  const handleVoiceInput = () => {
    onRequestPermission('microphone', {
      onGranted: () => {
        const SpeechRecognitionCtor =
          (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
          (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

        if (!SpeechRecognitionCtor) {
          onNavigate('voice');
          return;
        }

        const recognition = new SpeechRecognitionCtor();
        recognition.lang =
          speechLang === 'hi' ? 'hi-IN' : speechLang === 'en' ? 'en-US' : 'bn-BD';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        setListening(true);

        recognition.onresult = (event) => {
          const transcript = event.results?.[0]?.[0]?.transcript ?? '';
          if (transcript) {
            setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
            inputRef.current?.focus();
          }
          setListening(false);
        };
        recognition.onerror = () => setListening(false);
        recognition.onend = () => setListening(false);
        recognition.start();
      },
    });
  };

  const quickTools: Array<{
    view: NavView;
    title: string;
    subtitle: string;
    Icon: typeof Mic;
  }> = [
    {
      view: 'voice',
      title: isBn ? 'ভয়েস ও লাইভ চ্যাট' : 'Voice & Live',
      subtitle: isBn ? 'নারী কণ্ঠে স্বাভাবিক কথোপকথন' : 'Female TTS & Gemini Live',
      Icon: Mic,
    },
    {
      view: 'studio',
      title: isBn ? 'ইমেজ ও ফাইল স্টুডিও' : 'File & OCR Studio',
      subtitle: isBn ? 'PDF, DOCX, XLSX ও ছবি বিশ্লেষণ' : 'PDF, DOCX, XLSX & vision OCR',
      Icon: FileImage,
    },
    {
      view: 'tools',
      title: isBn ? 'AI টুলস সেন্টার' : 'AI Tools Center',
      subtitle: isBn ? 'সার্চ, অনুবাদ, কোডিং ও ক্যালকুলেটর' : 'Search, code, math & tools',
      Icon: Wrench,
    },
    {
      view: 'scam',
      title: isBn ? 'AI স্ক্যাম শনাক্তকরণ' : 'Scam Protection',
      subtitle: isBn ? 'বিকাশ, নগদ, OTP ও লিংক পরীক্ষা' : 'MFS, OTP & caller checks',
      Icon: ShieldAlert,
    },
  ];

  const statItems: Array<{
    view: NavView;
    value: number;
    label: string;
    Icon: typeof Brain;
  }> = [
    {
      view: 'memory',
      value: memories.length,
      label: isBn ? 'AI মেমোরি' : 'AI memories',
      Icon: Brain,
    },
    {
      view: 'caller',
      value: contactsCount,
      label: isBn ? 'স্থানীয় Contacts' : 'Contacts',
      Icon: Sparkles,
    },
    {
      view: 'blacklist',
      value: blacklistCount,
      label: isBn ? 'ব্ল্যাকলিস্ট নম্বর' : 'Blacklisted',
      Icon: ShieldAlert,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Split Hero with PORAN AI Logo */}
      <section className="relative overflow-hidden rounded-2xl border border-[#1E2D45] bg-[#0F1623]">
        {!bannerFailed && (
          <img
            src={BANNER_SRC}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-50"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-br from-[#070B12]/95 via-[#0B1220]/82 to-[#064E3B]/25" />

        <div className="relative z-10 grid items-stretch gap-5 p-5 md:grid-cols-[1fr_180px] md:p-6">
          <div className="flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#34D399]">
                PORAN STUDIO · Personal AI Assistant
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#F8FAFC] md:text-3xl">
                {isBn
                  ? 'আপনার স্মার্ট ব্যক্তিগত AI সহকারী'
                  : 'Your Personal AI Assistant'}
              </h1>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#CBD5E1]">
                {isBn
                  ? 'টেক্সট, ভয়েস ও লাইভ কথোপকথন, দীর্ঘমেয়াদী মেমোরি, ওয়েব সার্চ, ফাইল বিশ্লেষণ, কোডিং এবং নিরাপত্তা সুরক্ষা।'
                  : 'Text, female voice & Live conversation, long-term memory, web search, file analysis, coding help, and security protection.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('voice')}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] whitespace-nowrap"
              >
                <Mic className="h-4 w-4" />
                {isBn ? 'ভয়েস শুরু করুন' : 'Start Voice'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tools')}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#2F4361] bg-[#070B12]/70 px-4 text-sm font-medium text-[#F8FAFC] hover:border-[#10B981]/60 whitespace-nowrap"
              >
                {isBn ? 'AI টুলস' : 'Explore Tools'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="hidden md:flex items-center justify-center rounded-2xl border border-[#1E2D45]/90 bg-[#070B12]/70 p-3 backdrop-blur-sm">
            {!logoFailed ? (
              <img
                src={LOGO_SRC}
                alt="PORAN AI Emblem"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-32 w-32 rounded-2xl object-cover shadow-lg"
              />
            ) : (
              <ShieldAlert className="h-14 w-14 text-[#10B981]" aria-hidden="true" />
            )}
          </div>
        </div>
      </section>

      {/* 3-Column Bento Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        {statItems.map(({ view, value, label, Icon }) => (
          <button
            key={view}
            type="button"
            onClick={() => onNavigate(view)}
            className="flex flex-col items-start justify-between rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-3.5 text-left transition-colors hover:border-[#2F4361] hover:bg-[#151F30]"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <p className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                {value}
              </p>
              <Icon className="h-4 w-4 text-[#10B981] shrink-0" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs text-[#94A3B8] truncate w-full">{label}</p>
          </button>
        ))}
      </div>

      {/* Main AI Conversation Panel */}
      <section className="overflow-hidden rounded-2xl border border-[#1E2D45] bg-[#0F1623]">
        {/* Header with Role + Search + New Chat */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2D45] px-4 py-3.5 md:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#F8FAFC] truncate">
              {activeConversation?.title || (isBn ? 'PORAN AI কথোপকথন' : 'PORAN AI Chat')}
            </h2>
            <p className="text-xs text-[#94A3B8] font-mono">
              {model} · {femaleVoice}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AssistantRole)}
              aria-label={isBn ? 'AI ভূমিকা' : 'Assistant role'}
              className="min-h-[36px] rounded-lg border border-[#1E2D45] bg-[#070B12] pl-2.5 pr-7 text-xs text-[#E2E8F0]"
            >
              <option value="friend">{isBn ? 'AI বন্ধু' : 'AI Friend'}</option>
              <option value="assistant">{isBn ? 'ব্যক্তিগত সহকারী' : 'Personal Assistant'}</option>
              <option value="intelligent">{isBn ? 'বুদ্ধিমান বিশ্লেষক' : 'Intelligent AI'}</option>
            </select>

            <button
              type="button"
              onClick={() => setUseWebSearch((v) => !v)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                useWebSearch
                  ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399]'
                  : 'border-[#1E2D45] bg-[#070B12] text-[#94A3B8]'
              }`}
              aria-pressed={useWebSearch}
            >
              <Globe className="h-3.5 w-3.5" />
              {isBn ? 'সার্চ' : 'Web'}
            </button>

            <button
              type="button"
              onClick={() => {
                player.stop();
                onNewConversation();
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E2D45] bg-[#151F30] px-2.5 text-xs font-medium text-[#E2E8F0] hover:border-[#2F4361]"
            >
              <Plus className="h-3.5 w-3.5" />
              {isBn ? 'নতুন' : 'New'}
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="max-h-[460px] min-h-[180px] overflow-y-auto p-4 md:p-5 space-y-4 scrollbar-subtle">
          {messages.length === 0 ? (
            <div className="space-y-3 py-2">
              <p className="text-sm text-[#94A3B8]">
                {isBn
                  ? 'বাংলা, ইংরেজি বা হিন্দিতে যেকোনো প্রশ্ন লিখুন, ফাইল যুক্ত করুন বা মাইক্রোফোনে কথা বলুন।'
                  : 'Ask anything in Bangla, English, or Hindi — attach files, toggle Web Search, or speak naturally.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {quickPrompts.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void sendMessage(p)}
                    className="min-h-[40px] rounded-xl border border-[#1E2D45] bg-[#151F30] px-3.5 py-2 text-left text-xs text-[#E2E8F0] hover:border-[#10B981]/50 hover:text-white"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#10B981] text-[#042F2E] font-medium'
                      : msg.error
                        ? 'border border-[#F43F5E]/40 bg-[#F43F5E]/10 text-[#FDA4AF]'
                        : 'border border-[#1E2D45] bg-[#151F30] text-[#E2E8F0]'
                  }`}
                >
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {msg.attachments.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 rounded-md bg-black/20 px-2 py-0.5 text-[11px]"
                        >
                          <FileText className="h-3 w-3" />
                          {att.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {editingMsgId === msg.id ? (
                    <div className="space-y-2 min-w-[220px]">
                      <textarea
                        rows={2}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        className="w-full rounded-lg bg-white/90 p-2 text-xs text-[#042F2E]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditSave(msg.id)}
                          className="rounded-md bg-[#042F2E] px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          {isBn ? 'আবার পাঠান' : 'Resend'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMsgId(null)}
                          className="rounded-md bg-black/20 px-2.5 py-1 text-[11px]"
                        >
                          {isBn ? 'বাতিল' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  )}

                  {msg.searchUnavailableNote && (
                    <p className="mt-2 rounded-lg border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-2.5 py-1.5 text-[11px] text-[#FDE68A]">
                      {msg.searchUnavailableNote}
                    </p>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2.5 border-t border-[#1E2D45] pt-2 space-y-1">
                      <p className="text-[11px] font-semibold text-[#34D399]">
                        {isBn ? 'সূত্র:' : 'Sources:'}
                      </p>
                      {msg.sources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-[11px] text-[#93C5FD] hover:underline break-all"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span>{src.title || src.url}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Message metadata + actions */}
                <div className="mt-1 flex flex-wrap items-center gap-2 px-1 text-[11px] text-[#64748B]">
                  <span className="font-mono">
                    {new Date(msg.createdAt).toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.text)}
                    className="inline-flex items-center gap-1 hover:text-[#CBD5E1]"
                    aria-label={isBn ? 'কপি' : 'Copy'}
                  >
                    {copiedId === msg.id ? <Check className="h-3 w-3 text-[#34D399]" /> : <Copy className="h-3 w-3" />}
                  </button>

                  {msg.role === 'assistant' && !msg.error && (
                    <>
                      <button
                        type="button"
                        onClick={() => player.speak(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 hover:text-[#34D399]"
                        aria-label={isBn ? 'শুনুন' : 'Speak reply'}
                      >
                        {player.speakingId === msg.id ? (
                          <VolumeX className="h-3 w-3 text-[#F43F5E]" />
                        ) : player.loadingId === msg.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerate(idx)}
                        className="inline-flex items-center gap-1 hover:text-[#CBD5E1]"
                        aria-label={isBn ? 'পুনরায় উত্তর' : 'Regenerate'}
                      >
                        <RefreshCw className="h-3 w-3" />
                      </button>
                    </>
                  )}

                  {msg.role === 'user' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsgId(msg.id);
                        setEditDraft(msg.text);
                      }}
                      className="inline-flex items-center gap-1 hover:text-[#CBD5E1]"
                      aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSaveMemory(msg.id, msg.text)}
                    className="inline-flex items-center gap-1 hover:text-[#34D399]"
                    aria-label={isBn ? 'মেমোরিতে সংরক্ষণ' : 'Remember'}
                  >
                    {savedMemId === msg.id ? (
                      <Check className="h-3 w-3 text-[#34D399]" />
                    ) : (
                      <Brain className="h-3 w-3" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteMsg(msg.id)}
                    className="inline-flex items-center gap-1 hover:text-[#F87171]"
                    aria-label={isBn ? 'মুছুন' : 'Delete message'}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#94A3B8]" aria-live="polite">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
              {isBn ? 'PORAN AI ভাবছে...' : 'PORAN AI is thinking...'}
            </div>
          )}
        </div>

        {/* Pending attachments strip */}
        {(attachments.length > 0 || fileError) && (
          <div className="border-t border-[#1E2D45] px-4 py-2.5 space-y-2">
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2D45] bg-[#151F30] px-2.5 py-1 text-xs text-[#E2E8F0]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#34D399]" />
                    <span className="max-w-[140px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                      aria-label={isBn ? 'সরান' : 'Remove'}
                    >
                      <X className="h-3.5 w-3.5 text-[#94A3B8] hover:text-white" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {fileError && <p className="text-xs text-[#FCA5A5]">{fileError}</p>}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleSubmit} className="border-t border-[#1E2D45] p-3.5 md:p-4">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={SUPPORTED_FILE_ACCEPT}
            onChange={(e) => void handleAttachFiles(e.target.files)}
            className="hidden"
          />
          <div className="flex items-end gap-2">
            <button
              type="button"
              disabled={attachments.length >= 3}
              onClick={() => fileRef.current?.click()}
              className="flex h-12 w-11 shrink-0 items-center justify-center rounded-xl border border-[#1E2D45] bg-[#151F30] text-[#CBD5E1] hover:border-[#2F4361] hover:text-white disabled:opacity-40"
              aria-label={isBn ? 'ফাইল যুক্ত করুন' : 'Attach file'}
            >
              <Paperclip className="h-4 w-4" />
            </button>

            <label htmlFor="ai-assistant-input" className="sr-only">
              {isBn ? 'আপনার প্রশ্ন লিখুন' : 'Write your message'}
            </label>
            <textarea
              id="ai-assistant-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage(input);
                }
              }}
              rows={1}
              placeholder={
                isBn
                  ? 'বাংলা, ইংরেজি বা হিন্দিতে লিখুন...'
                  : 'Message PORAN AI in Bangla, English, or Hindi...'
              }
              className="min-h-[48px] max-h-[120px] flex-1 resize-none rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 py-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
            />

            <button
              type="button"
              onClick={handleVoiceInput}
              className={`flex h-12 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                listening
                  ? 'border-[#F43F5E] bg-[#F43F5E]/20 text-[#FDA4AF]'
                  : 'border-[#1E2D45] bg-[#151F30] text-[#CBD5E1] hover:border-[#2F4361] hover:text-white'
              }`}
              aria-label={isBn ? 'মাইক্রোফোনে কথা বলুন' : 'Voice input'}
            >
              <Mic className="h-4 w-4" />
            </button>

            <button
              type="submit"
              disabled={loading || (!input.trim() && attachments.length === 0)}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#10B981] text-[#042F2E] hover:bg-[#34D399] disabled:opacity-40"
              aria-label={isBn ? 'পাঠান' : 'Send message'}
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </section>

      {/* Quick Core Modules Grid */}
      <section>
        <h2 className="text-sm font-semibold text-[#94A3B8]">
          {isBn ? 'দ্রুত অ্যাক্সেস' : 'Quick modules'}
        </h2>
        <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
          {quickTools.map(({ view, title, subtitle, Icon }) => (
            <button
              key={view}
              type="button"
              onClick={() => onNavigate(view)}
              className="group flex min-h-[64px] items-center gap-3.5 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-3.5 text-left transition-colors hover:border-[#10B981]/50 hover:bg-[#151F30]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#151F30] text-[#34D399] group-hover:bg-[#10B981] group-hover:text-[#042F2E]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[#F8FAFC] truncate">{title}</p>
                <p className="mt-0.5 text-xs text-[#94A3B8] truncate">{subtitle}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#64748B] group-hover:text-[#34D399]" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}
