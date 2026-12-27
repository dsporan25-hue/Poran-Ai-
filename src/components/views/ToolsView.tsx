import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  BookOpen,
  Brain,
  Calculator,
  Code2,
  ExternalLink,
  FileImage,
  Globe,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  PenTool,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Sigma,
  Smartphone,
  UserSearch,
} from 'lucide-react';
import type {
  AIModelId,
  AppLanguage,
  NavView,
  SourceCitation,
} from '../../types';
import { evaluateExpression } from '../../utils/calculator';

interface ToolsViewProps {
  language: AppLanguage;
  model: AIModelId;
  onNavigate: (view: NavView) => void;
}

type InlineToolId =
  | 'web-search'
  | 'translate'
  | 'write'
  | 'coding'
  | 'math'
  | 'study'
  | 'calculator';

export function ToolsView({ language, model, onNavigate }: ToolsViewProps) {
  const isBn = language === 'bn';
  const [activeTool, setActiveTool] = useState<InlineToolId | null>(null);
  const [prompt, setPrompt] = useState('');
  const [targetLang, setTargetLang] = useState('English');
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState('');
  const [sources, setSources] = useState<SourceCitation[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Calculator state
  const [calcExpr, setCalcExpr] = useState('');
  const [calcResult, setCalcResult] = useState<string | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);

  const openInline = (id: InlineToolId) => {
    setActiveTool(id);
    setPrompt('');
    setOutput('');
    setSources([]);
    setError(null);
  };

  const runAITool = async () => {
    if (!activeTool || activeTool === 'calculator' || !prompt.trim()) return;
    setLoading(true);
    setError(null);
    setOutput('');
    setSources([]);

    try {
      const res = await fetch('/api/ai/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tool: activeTool,
          prompt: prompt.trim(),
          extra: activeTool === 'translate' ? targetLang : '',
          model,
          language,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        sources?: SourceCitation[];
        error?: string;
      };
      if (!res.ok || !data.reply) {
        setError(data.error || (isBn ? 'ফলাফল পাওয়া যায়নি।' : 'Tool execution failed.'));
      } else {
        setOutput(data.reply);
        setSources(Array.isArray(data.sources) ? data.sources : []);
      }
    } catch {
      setError(isBn ? 'সার্ভারের সাথে সংযোগ করা যায়নি।' : 'Server connection failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCalculate = (exprOverride?: string) => {
    const raw = exprOverride ?? calcExpr;
    const res = evaluateExpression(raw);
    if (res.ok && res.formatted !== undefined) {
      setCalcResult(res.formatted);
      setCalcError(null);
    } else {
      setCalcResult(null);
      setCalcError(res.error || 'Invalid expression');
    }
  };

  const inlineMeta: Record<
    InlineToolId,
    { titleBn: string; titleEn: string; placeholderBn: string; placeholderEn: string }
  > = {
    'web-search': {
      titleBn: 'লাইভ ওয়েব সার্চ ও গবেষণা',
      titleEn: 'Live Web Search & Research',
      placeholderBn: 'যেকোনো সাম্প্রতিক খবর বা তথ্য খুঁজুন...',
      placeholderEn: 'Search live web information with source citations...',
    },
    translate: {
      titleBn: 'বহুভাষিক অনুবাদক (Translator)',
      titleEn: 'AI Translator',
      placeholderBn: 'বাংলা, ইংরেজি, হিন্দি বা যেকোনো ভাষার লেখা দিন...',
      placeholderEn: 'Paste text in Bangla, English, Hindi, or any language...',
    },
    write: {
      titleBn: 'রাইটিং সহকারী',
      titleEn: 'Writing Assistant',
      placeholderBn: 'ইমেইল, পোস্ট, আবেদনপত্র বা সারাংশ কী লিখতে চান তা বলুন...',
      placeholderEn: 'Describe the email, post, essay, or message to write...',
    },
    coding: {
      titleBn: 'কোডিং ও Android সহকারী',
      titleEn: 'Coding & Android Assistant',
      placeholderBn: 'কোড লিখুন, বাগ বা Gradle এরর পেস্ট করুন অথবা GitHub Actions ওয়ার্কফ্লো চান...',
      placeholderEn: 'Paste code, Gradle errors, Kotlin/TS questions, or request GitHub Actions YAML...',
    },
    math: {
      titleBn: 'ধাপে ধাপে গণিত সমাধানকারী',
      titleEn: 'Step-by-Step Math Solver',
      placeholderBn: 'গণিতের প্রশ্ন বা সমীকরণ লিখুন...',
      placeholderEn: 'Enter a math problem or equation...',
    },
    study: {
      titleBn: 'স্টাডি ও ব্যাখ্যা সহকারী',
      titleEn: 'Study Assistant',
      placeholderBn: 'কোন কঠিন বিষয় সহজ বাংলায়/ইংরেজিতে বুঝতে চান?',
      placeholderEn: 'Enter any topic to break down simply with examples...',
    },
    calculator: {
      titleBn: 'নিরাপদ ক্যালকুলেটর',
      titleEn: 'Safe Calculator',
      placeholderBn: 'যেমন: (1250 * 15%) + sqrt(144)',
      placeholderEn: 'e.g. (1250 * 15%) + sqrt(144)',
    },
  };

  if (activeTool) {
    const meta = inlineMeta[activeTool];
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setActiveTool(null)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg px-2 text-xs font-medium text-[#94A3B8] hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          {isBn ? 'সব টুলসে ফিরে যান' : 'Back to Tools Center'}
        </button>

        <section className="space-y-4 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6">
          <h1 className="text-xl font-bold text-[#F8FAFC]">
            {isBn ? meta.titleBn : meta.titleEn}
          </h1>

          {activeTool === 'calculator' ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={calcExpr}
                  onChange={(e) => setCalcExpr(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCalculate();
                  }}
                  placeholder={isBn ? meta.placeholderBn : meta.placeholderEn}
                  className="min-h-[48px] flex-1 rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 font-mono text-base text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleCalculate()}
                  className="min-h-[48px] rounded-xl bg-[#10B981] px-6 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399]"
                >
                  {isBn ? 'হিসাব করুন' : 'Calculate'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2 sm:max-w-sm">
                {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '%', '+'].map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCalcExpr((prev) => prev + key)}
                      className="min-h-[44px] rounded-lg border border-[#1E2D45] bg-[#151F30] font-mono text-sm font-semibold text-[#F8FAFC] hover:border-[#10B981]/50"
                    >
                      {key}
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCalcExpr('');
                    setCalcResult(null);
                    setCalcError(null);
                  }}
                  className="col-span-2 min-h-[44px] rounded-lg border border-[#DC2626]/40 text-xs font-semibold text-[#F87171]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => handleCalculate()}
                  className="col-span-2 min-h-[44px] rounded-lg bg-[#10B981] text-sm font-semibold text-[#042F2E]"
                >
                  =
                </button>
              </div>
              {calcResult !== null && (
                <div className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 px-4 py-3 font-mono text-2xl font-bold text-[#34D399] tabular-nums">
                  {calcResult}
                </div>
              )}
              {calcError && (
                <p className="text-xs text-[#FCA5A5]">{calcError}</p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {activeTool === 'translate' && (
                <div className="flex items-center gap-3">
                  <label htmlFor="target-lang" className="text-xs text-[#94A3B8]">
                    {isBn ? 'লক্ষ্য ভাষা:' : 'Target language:'}
                  </label>
                  <select
                    id="target-lang"
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="min-h-[40px] rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
                  >
                    <option value="Bangla">বাংলা (Bangla)</option>
                    <option value="English">English</option>
                    <option value="Hindi">हिन्दी (Hindi)</option>
                    <option value="Arabic">العربية (Arabic)</option>
                    <option value="Spanish">Español (Spanish)</option>
                    <option value="French">Français (French)</option>
                  </select>
                </div>
              )}

              <textarea
                rows={activeTool === 'coding' ? 7 : 4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={isBn ? meta.placeholderBn : meta.placeholderEn}
                className={`w-full resize-y rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 py-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none ${
                  activeTool === 'coding' ? 'font-mono' : ''
                }`}
              />

              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={runAITool}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {isBn ? 'চালাও' : 'Run Tool'}
              </button>

              {error && (
                <div role="alert" className="rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-3 text-xs text-[#FCA5A5]">
                  {error}
                </div>
              )}

              {output && (
                <div className="space-y-3 rounded-xl border border-[#1E2D45] bg-[#070B12] p-4">
                  <div className="text-sm leading-relaxed text-[#E2E8F0] whitespace-pre-wrap">
                    {output}
                  </div>
                  {sources.length > 0 && (
                    <div className="border-t border-[#1E2D45] pt-3 space-y-1.5">
                      <p className="text-xs font-semibold text-[#34D399]">
                        {isBn ? 'সূত্র (Sources):' : 'Sources:'}
                      </p>
                      <div className="flex flex-col gap-1">
                        {sources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-[#93C5FD] hover:underline break-all"
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span>{src.title || src.url}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    );
  }

  const aiCards: Array<{
    title: string;
    subtitle: string;
    Icon: typeof Globe;
    onClick: () => void;
  }> = [
    {
      title: isBn ? 'ওয়েব সার্চ' : 'Web Search',
      subtitle: isBn ? 'Google Search ভিত্তিক তথ্য ও সূত্র' : 'Live Google Search with citations',
      Icon: Globe,
      onClick: () => openInline('web-search'),
    },
    {
      title: isBn ? 'ইমেজ ও ফাইল স্টুডিও' : 'Image & File Studio',
      subtitle: isBn ? 'OCR, PDF, DOCX, XLSX বিশ্লেষণ' : 'OCR, PDF, DOCX, XLSX & Q&A',
      Icon: FileImage,
      onClick: () => onNavigate('studio'),
    },
    {
      title: isBn ? 'ভয়েস ও লাইভ সহকারী' : 'Voice Assistant',
      subtitle: isBn ? 'নারী কণ্ঠে ভয়েস ও Live API' : 'Female TTS & Gemini Live session',
      Icon: Mic,
      onClick: () => onNavigate('voice'),
    },
    {
      title: isBn ? 'দীর্ঘমেয়াদী মেমোরি' : 'AI Memory',
      subtitle: isBn ? 'পছন্দ, নির্দেশনা ও নোট নিয়ন্ত্রণ' : 'View, edit & control saved memories',
      Icon: Brain,
      onClick: () => onNavigate('memory'),
    },
    {
      title: isBn ? 'অনুবাদক (Translator)' : 'Translator',
      subtitle: isBn ? 'বাংলা, ইংরেজি, হিন্দি ও আরও ভাষা' : 'Bangla, English, Hindi & global',
      Icon: Languages,
      onClick: () => openInline('translate'),
    },
    {
      title: isBn ? 'কোডিং সহকারী' : 'Coding Assistant',
      subtitle: isBn ? 'কোড, Gradle ও GitHub Actions' : 'Code, debug, Gradle & CI/CD',
      Icon: Code2,
      onClick: () => openInline('coding'),
    },
    {
      title: isBn ? 'রাইটিং সহকারী' : 'Writing Assistant',
      subtitle: isBn ? 'ইমেইল, পোস্ট ও সারাংশ রচনা' : 'Draft emails, posts & summaries',
      Icon: PenTool,
      onClick: () => openInline('write'),
    },
    {
      title: isBn ? 'স্টাডি সহকারী' : 'Study Assistant',
      subtitle: isBn ? 'কঠিন বিষয় সহজ উদাহরণে বোঝা' : 'Simple explanations & key notes',
      Icon: BookOpen,
      onClick: () => openInline('study'),
    },
    {
      title: isBn ? 'ক্যালকুলেটর' : 'Calculator',
      subtitle: isBn ? 'বাংলা/ইংরেজি সংখ্যায় দ্রুত হিসাব' : 'Instant safe math calculator',
      Icon: Calculator,
      onClick: () => openInline('calculator'),
    },
    {
      title: isBn ? 'গণিত সমাধানকারী' : 'Math Solver',
      subtitle: isBn ? 'ধাপে ধাপে সমাধান ও ব্যাখ্যা' : 'Step-by-step AI math solutions',
      Icon: Sigma,
      onClick: () => openInline('math'),
    },
    {
      title: isBn ? 'রিমাইন্ডার ম্যানেজার' : 'Reminder Manager',
      subtitle: isBn ? 'কাজ ও সময়ের রিমাইন্ডার সংরক্ষণ' : 'Local reminders & alerts',
      Icon: Smartphone,
      onClick: () => onNavigate('reminders'),
    },
    {
      title: isBn ? 'মোবাইল কন্ট্রোল' : 'Android Controls',
      subtitle: isBn ? 'নিরাপদ কল, SMS ও অ্যাপ শর্টকাট' : 'Safe dial, SMS & app intents',
      Icon: Smartphone,
      onClick: () => onNavigate('android-control'),
    },
  ];

  const securityCards: Array<{ view: NavView; title: string; subtitle: string; Icon: typeof Phone }> = [
    {
      view: 'phone-search',
      title: isBn ? 'নম্বর সার্চ' : 'Phone Search',
      subtitle: isBn ? 'BD ফরম্যাট ও অপারেটর যাচাই' : 'BD format & operator lookup',
      Icon: Phone,
    },
    {
      view: 'whatsapp',
      title: isBn ? 'WhatsApp চেকার' : 'WhatsApp Direct',
      subtitle: isBn ? 'Save না করেই চ্যাট লিংক' : 'Official Click-to-Chat link',
      Icon: MessageSquare,
    },
    {
      view: 'imo',
      title: isBn ? 'IMO চেকার' : 'IMO Direct',
      subtitle: isBn ? 'আন্তর্জাতিক নম্বর প্রস্তুতি' : 'Direct deep link helper',
      Icon: Smartphone,
    },
    {
      view: 'facebook',
      title: isBn ? 'Facebook Fake ID' : 'Fake Facebook ID',
      subtitle: isBn ? 'স্ক্রিনশট ও ছবির বিশ্লেষণ' : 'Visible profile & photo cues',
      Icon: UserSearch,
    },
    {
      view: 'scam',
      title: isBn ? 'স্ক্যাম শনাক্তকরণ' : 'Scam Detection',
      subtitle: isBn ? 'OTP, বিকাশ, নগদ ও লিংক চেক' : 'MFS, OTP & phishing checks',
      Icon: ShieldAlert,
    },
    {
      view: 'caller',
      title: isBn ? 'অচেনা কলার সুরক্ষা' : 'Caller Protection',
      subtitle: isBn ? 'Contacts ম্যাচ ও কলার রিপোর্ট' : 'Contacts match & alerts',
      Icon: ShieldCheck,
    },
    {
      view: 'blacklist',
      title: isBn ? 'ব্ল্যাকলিস্ট' : 'Blacklist',
      subtitle: isBn ? 'সন্দেহজনক নম্বর সংরক্ষণ' : 'Personal blocked list',
      Icon: Ban,
    },
  ];

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'AI টুলস সেন্টার' : 'AI Tools Center'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'দৈনন্দিন কাজ, গবেষণা, কোডিং, ফাইল বিশ্লেষণ ও ব্যক্তিগত নিরাপত্তার সব কার্যকর টুল এক জায়গায়।'
            : 'Real working AI, productivity, coding, file analysis, and security tools organized by category.'}
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#94A3B8]">
          {isBn ? 'AI ও উৎপাদনশীলতা টুলস' : 'AI & Productivity'}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {aiCards.map(({ title, subtitle, Icon, onClick }) => (
            <button
              key={title}
              type="button"
              onClick={onClick}
              className="group flex min-h-[72px] items-center gap-3.5 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-4 text-left transition-colors hover:border-[#10B981]/50 hover:bg-[#151F30]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#151F30] text-[#34D399] group-hover:bg-[#10B981] group-hover:text-[#042F2E]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#F8FAFC]">{title}</p>
                <p className="mt-0.5 truncate text-xs text-[#94A3B8]">{subtitle}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#64748B] group-hover:text-[#34D399]" />
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#94A3B8]">
          {isBn ? 'নিরাপত্তা ও কলার সুরক্ষা' : 'Security & Caller Suite'}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {securityCards.map(({ view, title, subtitle, Icon }) => (
            <button
              key={view}
              type="button"
              onClick={() => onNavigate(view)}
              className="group flex min-h-[68px] items-center gap-3.5 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-3.5 text-left transition-colors hover:border-[#10B981]/50 hover:bg-[#151F30]"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#151F30] text-[#34D399] group-hover:bg-[#10B981] group-hover:text-[#042F2E]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#F8FAFC]">{title}</p>
                <p className="mt-0.5 truncate text-xs text-[#94A3B8]">{subtitle}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#64748B] group-hover:text-[#34D399]" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
