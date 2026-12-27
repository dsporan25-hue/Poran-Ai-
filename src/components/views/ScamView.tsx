import { FormEvent, useMemo, useState } from 'react';
import { ClipboardPaste, Loader2, ShieldAlert } from 'lucide-react';
import type { AppLanguage, PermissionKey, RiskReport } from '../../types';
import { detectLocalScamSignals, estimateBaselineRisk } from '../../utils/scamRules';
import { ImageUploadField, type UploadedImageAsset } from '../ImageUploadField';
import { RiskReportView } from '../RiskReportView';

interface ScamViewProps {
  language: AppLanguage;
  onRecordHistory: (entry: {
    kind: 'scam';
    query: string;
    summary: string;
    riskLevel?: RiskReport['riskLevel'];
  }) => void;
  onRequestPermission: (
    key: PermissionKey,
    callbacks?: { onGranted?: () => void; onDenied?: () => void }
  ) => void;
  onOpenCamera: (callback: (asset: UploadedImageAsset) => void) => void;
  onHighRiskAlert: (title: string, body: string) => void;
}

export function ScamView({
  language,
  onRecordHistory,
  onRequestPermission,
  onOpenCamera,
  onHighRiskAlert,
}: ScamViewProps) {
  const isBn = language === 'bn';
  const [messageText, setMessageText] = useState('');
  const [senderInfo, setSenderInfo] = useState('');
  const [screenshot, setScreenshot] = useState<UploadedImageAsset | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [report, setReport] = useState<RiskReport | null>(null);

  const localSignals = useMemo(
    () => detectLocalScamSignals(messageText),
    [messageText]
  );
  const localRiskPreview = useMemo(
    () => estimateBaselineRisk(localSignals, messageText.trim().length),
    [localSignals, messageText]
  );

  const handlePaste = () => {
    onRequestPermission('clipboard', {
      onGranted: async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text) setMessageText(text);
        } catch {
          // Ignore empty or denied clipboard
        }
      },
    });
  };

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setReport(null);

    if (!messageText.trim() && !screenshot) {
      setErrorMsg(
        isBn
          ? 'বিশ্লেষণের জন্য মেসেজের লেখা অথবা একটি স্ক্রিনশট দিন।'
          : 'Paste a suspicious message or upload a screenshot to analyze.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/ai/scam-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          text: messageText.trim(),
          senderInfo: senderInfo.trim(),
          image: screenshot
            ? { mimeType: screenshot.mimeType, data: screenshot.base64 }
            : null,
        }),
      });
      const data = (await res.json()) as { report?: RiskReport; error?: string };
      if (!res.ok || !data.report) {
        setErrorMsg(
          data.error ||
            (isBn
              ? 'AI বিশ্লেষণ সম্পন্ন করা যায়নি।'
              : 'Could not complete AI scam analysis.')
        );
        return;
      }
      setReport(data.report);
      onRecordHistory({
        kind: 'scam',
        query:
          messageText.trim().slice(0, 60) ||
          senderInfo.trim() ||
          'Screenshot Scam Check',
        summary: data.report.summary.slice(0, 120),
        riskLevel: data.report.riskLevel,
      });

      if (data.report.riskLevel === 'HIGH RISK') {
        onHighRiskAlert(
          'PORAN AI — HIGH RISK',
          isBn
            ? 'উচ্চ ঝুঁকিপূর্ণ প্রতারণার লক্ষণ পাওয়া গেছে। কোনো টাকা বা OTP দেবেন না।'
            : 'High-risk scam indicators detected. Do not send money or share OTP.'
        );
      }
    } catch {
      setErrorMsg(
        isBn
          ? 'সার্ভারের সাথে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।'
          : 'Could not reach the server. Please check your internet connection.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'AI স্ক্যাম শনাক্তকরণ' : 'AI Scam Detection'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'সন্দেহজনক SMS, WhatsApp/IMO মেসেজ বা স্ক্রিনশট বিশ্লেষণ করে বিকাশ/নগদ প্রতারণা, OTP চুরি, জরুরি চাপ ও ভুয়া লিংক শনাক্ত করুন।'
            : 'Inspect suspicious messages or screenshots for bKash/Nagad money requests, OTP theft, urgency pressure, impersonation, and phishing links.'}
        </p>
      </header>

      <form onSubmit={handleAnalyze} className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6 space-y-5">
        <div>
          <label htmlFor="scam-sender" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            {isBn ? 'প্রেরকের নম্বর বা উৎস (ঐচ্ছিক)' : 'Sender number or source (optional)'}
          </label>
          <input
            id="scam-sender"
            type="text"
            value={senderInfo}
            onChange={(e) => setSenderInfo(e.target.value)}
            placeholder={isBn ? 'যেমন: +88017..., অপরিচিত IMO কল...' : 'e.g., +88017..., unknown SMS / WhatsApp'}
            className="min-h-[44px] w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="scam-text" className="text-xs font-medium text-[#94A3B8]">
              {isBn ? 'সন্দেহজনক মেসেজের লেখা' : 'Suspicious message text'}
            </label>
            <button
              type="button"
              onClick={handlePaste}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#1A2538] hover:text-white"
            >
              <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'পেস্ট করুন' : 'Paste'}
            </button>
          </div>
          <textarea
            id="scam-text"
            rows={5}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={
              isBn
                ? 'মেসেজটি এখানে পেস্ট করুন (যেমন: টাকা চাওয়া, বিকাশ/নগদ, OTP কোড, জরুরি চাপ বা অচেনা লিংক)...'
                : 'Paste the message here (money requests, bKash/Nagad, OTP requests, urgent claims, or suspicious links)...'
            }
            className="w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 py-3 text-sm leading-relaxed text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
        </div>

        {/* Immediate Local Pattern Hints (Offline-capable, honest) */}
        {localSignals.length > 0 && (
          <div className="rounded-xl border border-[#1E2D45] bg-[#151F30] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#F8FAFC]">
                {isBn ? 'তাৎক্ষণিক স্থানীয় প্যাটার্ন ইঙ্গিত' : 'Instant local pattern cues'}
              </p>
              <span className="font-mono text-xs text-[#FBBF24]">
                {isBn ? 'প্রাথমিক' : 'Preliminary'}: {localRiskPreview}
              </span>
            </div>
            <ul className="space-y-1.5 text-xs text-[#CBD5E1]">
              {localSignals.map((sig) => (
                <li key={sig.id} className="flex flex-wrap items-baseline gap-x-2">
                  <span className={sig.severity === 'high' ? 'text-[#F87171]' : 'text-[#FBBF24]'}>
                    {isBn ? sig.titleBn : sig.titleEn}
                  </span>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    ({sig.matchedTerms.join(', ')})
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <ImageUploadField
          label={isBn ? 'মেসেজ Screenshot আপলোড (ঐচ্ছিক)' : 'Message screenshot (optional)'}
          hint={
            isBn
              ? 'SMS, WhatsApp, IMO বা Messenger চ্যাটের স্ক্রিনশট সরাসরি বিশ্লেষণ করুন।'
              : 'Upload a screenshot from SMS, WhatsApp, IMO, or Messenger for visual inspection.'
          }
          value={screenshot}
          language={language}
          onChange={setScreenshot}
          onRequestCamera={() =>
            onRequestPermission('camera', {
              onGranted: () => onOpenCamera(setScreenshot),
            })
          }
        />

        {errorMsg && (
          <p className="text-sm text-[#F87171]" role="alert">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#10B981] px-6 py-2.5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            )}
            {loading
              ? isBn ? 'AI বিশ্লেষণ করছে...' : 'Analyzing with AI...'
              : isBn ? 'AI স্ক্যাম বিশ্লেষণ চালান' : 'Run AI scam check'}
          </button>
          <span className="text-xs text-[#64748B]">
            {isBn
              ? 'তথ্য কম হলে INSUFFICIENT INFORMATION দেখানো হবে'
              : 'Returns INSUFFICIENT INFORMATION if evidence is limited'}
          </span>
        </div>
      </form>

      {report && <RiskReportView report={report} language={language} />}
    </div>
  );
}
