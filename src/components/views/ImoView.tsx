import { FormEvent, useState } from 'react';
import { Check, Copy, ExternalLink, Info, PhoneCall } from 'lucide-react';
import type { AppLanguage, PhoneAnalysis } from '../../types';
import { normalizePhoneNumber } from '../../utils/phone';

interface ImoViewProps {
  language: AppLanguage;
  sharedPhone: string;
  onSharedPhoneChange: (val: string) => void;
  onRecordHistory: (entry: { kind: 'imo'; query: string; summary: string; operator?: string }) => void;
}

export function ImoView({
  language,
  sharedPhone,
  onSharedPhoneChange,
  onRecordHistory,
}: ImoViewProps) {
  const isBn = language === 'bn';
  const [analysis, setAnalysis] = useState<PhoneAnalysis | null>(() => {
    const res = normalizePhoneNumber(sharedPhone);
    return res.valid ? res : null;
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCheck = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = normalizePhoneNumber(sharedPhone);
    if (!res.valid) {
      setAnalysis(null);
      setErrorMsg(
        isBn
          ? 'সঠিক আন্তর্জাতিক বা বাংলাদেশি নম্বর লিখুন।'
          : 'Please enter a valid Bangladesh or international phone number.'
      );
      return;
    }
    setAnalysis(res);
    onRecordHistory({
      kind: 'imo',
      query: res.e164,
      operator: res.operator,
      summary: isBn
        ? 'IMO নম্বর যাচাই — UNKNOWN STATUS (অনুমোদিত পাবলিক API নেই)'
        : 'IMO lookup — UNKNOWN STATUS (no public verification API)',
    });
  };

  const handleCopy = async () => {
    if (!analysis?.e164) return;
    try {
      await navigator.clipboard.writeText(analysis.e164);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore copy error
    }
  };

  const androidIntentUrl = analysis?.valid
    ? `intent://search?phone=${encodeURIComponent(analysis.e164)}#Intent;scheme=imo;package=com.imo.android.imoim;end`
    : '';

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'IMO ডাইরেক্ট নম্বর চেকার' : 'IMO Direct Number Checker'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'নম্বরটি ফরম্যাট করে অনুমোদিত ডিপ-লিংক বা Android Intent-এর মাধ্যমে IMO অ্যাপে খুঁজুন।'
            : 'Validate phone format and launch the authorized IMO deep link / Android intent to search directly inside IMO.'}
        </p>
      </header>

      <form onSubmit={handleCheck} className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 space-y-4">
        <div>
          <label htmlFor="imo-phone-input" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            {isBn ? 'ফোন নম্বর' : 'Phone number'}
          </label>
          <input
            id="imo-phone-input"
            type="tel"
            value={sharedPhone}
            onChange={(e) => onSharedPhoneChange(e.target.value)}
            placeholder="017XXXXXXXX or +88017XXXXXXXX"
            className="min-h-[48px] w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 font-mono text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
        </div>
        {errorMsg && (
          <p className="text-sm text-[#F87171]" role="alert">
            {errorMsg}
          </p>
        )}
        <button
          type="submit"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#10B981] px-6 py-2.5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399]"
        >
          {isBn ? 'IMO লুকআপ প্রস্তুত করুন' : 'Prepare IMO lookup'}
        </button>
      </form>

      {analysis && analysis.valid && (
        <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1E2D45] pb-4">
            <div>
              <p className="text-xs font-medium text-[#FBBF24]">
                UNKNOWN STATUS · {isBn ? 'স্বয়ংক্রিয় যাচাই সম্ভব নয়' : 'Cannot auto-verify'}
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                {analysis.displayFormatted}
              </p>
              <p className="mt-1 text-xs text-[#94A3B8] font-mono">
                {analysis.e164} · {analysis.countryName} · {analysis.operator}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#151F30] px-4 text-xs font-medium text-[#E2E8F0] hover:bg-[#1E2A3F]"
            >
              {copied ? <Check className="h-4 w-4 text-[#4ADE80]" /> : <Copy className="h-4 w-4" />}
              {copied ? (isBn ? 'নম্বর কপি হয়েছে' : 'Copied') : isBn ? 'নম্বর কপি করুন' : 'Copy number'}
            </button>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href={androidIntentUrl}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#10B981] px-5 py-2.5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399]"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {isBn ? 'IMO অ্যাপে খুলুন (Android)' : 'Open in IMO (Android)'}
            </a>
            <a
              href="https://imo.im/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#151F30] px-4 text-sm font-medium text-[#E2E8F0] hover:bg-[#1E2A3F]"
            >
              {isBn ? 'অফিসিয়াল IMO ওয়েবসাইট' : 'Official IMO website'}
            </a>
            <a
              href={analysis.telUrl}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2D45] px-4 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F30]"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              {isBn ? 'ডায়ালারে নিন' : 'Open dialer'}
            </a>
          </div>

          <div className="border-t border-[#1E2D45] pt-4 flex items-start gap-2.5 text-xs leading-relaxed text-[#94A3B8]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            <p>
              {isBn
                ? 'IMO কোনো অননুমোদিত পাবলিক অ্যাকাউন্ট যাচাই API দেয় না এবং ওয়েব ব্রাউজার থেকে ফোনে IMO ইনস্টল আছে কি না তা সরাসরি পড়া যায় না। তাই PORAN AI কোনো গোপন স্ক্র্যাপিং ব্যবহার করে না এবং সত্যতা বজায় রেখে UNKNOWN STATUS দেখায়। নম্বরটি কপি করে IMO-এর Add Contact / Search অপশনে পেস্ট করুন।'
                : 'IMO does not provide an authorized public API to verify account existence, and web browsers cannot detect whether IMO is installed on your device. PORAN AI avoids scraping and honestly displays UNKNOWN STATUS. Copy the formatted number and paste it inside IMO.'}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
