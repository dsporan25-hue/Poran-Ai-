import { FormEvent, useState } from 'react';
import { Check, Copy, ExternalLink, Info, MessageSquare } from 'lucide-react';
import type { AppLanguage, PhoneAnalysis, WhatsAppObservation } from '../../types';
import { isSafeExternalUrl, normalizePhoneNumber } from '../../utils/phone';

interface WhatsAppViewProps {
  language: AppLanguage;
  sharedPhone: string;
  onSharedPhoneChange: (val: string) => void;
  observations: WhatsAppObservation[];
  onSaveObservation: (obs: WhatsAppObservation) => void;
  onRecordHistory: (entry: { kind: 'whatsapp'; query: string; summary: string; operator?: string }) => void;
}

export function WhatsAppView({
  language,
  sharedPhone,
  onSharedPhoneChange,
  observations,
  onSaveObservation,
  onRecordHistory,
}: WhatsAppViewProps) {
  const isBn = language === 'bn';
  const [analysis, setAnalysis] = useState<PhoneAnalysis | null>(() => {
    const res = normalizePhoneNumber(sharedPhone);
    return res.valid ? res : null;
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const handlePrepare = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = normalizePhoneNumber(sharedPhone);
    if (!res.valid) {
      setAnalysis(null);
      setErrorMsg(
        isBn
          ? 'সঠিক আন্তর্জাতিক বা বাংলাদেশি মোবাইল নম্বর লিখুন।'
          : 'Enter a valid Bangladesh or international mobile number.'
      );
      return;
    }
    setAnalysis(res);
    onRecordHistory({
      kind: 'whatsapp',
      query: res.e164,
      operator: res.operator,
      summary: isBn
        ? 'WhatsApp Click-to-Chat লিংক প্রস্তুত (অ্যাকাউন্ট স্ট্যাটাস অযাচাইকৃত)'
        : 'WhatsApp Click-to-Chat link prepared (account status unverified)',
    });
  };

  const currentObs = analysis?.valid
    ? observations.find((o) => o.e164 === analysis.e164)
    : undefined;

  const setStatus = (status: WhatsAppObservation['status']) => {
    if (!analysis?.valid) return;
    onSaveObservation({
      e164: analysis.e164,
      status,
      note:
        status === 'confirmed_found'
          ? isBn
            ? 'ব্যবহারকারী নিজে WhatsApp-এ চ্যাট খুলে অ্যাকাউন্টটি দেখেছেন'
            : 'User opened WhatsApp and confirmed account appeared'
          : status === 'confirmed_not_found'
            ? isBn
              ? 'WhatsApp জানিয়েছে এই নম্বরটি নিবন্ধিত নয়'
              : 'WhatsApp reported this number is not registered'
            : isBn
              ? 'অ্যাকাউন্ট স্ট্যাটাস এখনো নিশ্চিত হয়নি'
              : 'Account status not yet verified',
      updatedAt: new Date().toISOString(),
    });
  };

  const copyLink = async () => {
    if (!analysis?.whatsappUrl) return;
    try {
      await navigator.clipboard.writeText(analysis.whatsappUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore copy failure
    }
  };

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'WhatsApp ডাইরেক্ট নম্বর চেকার' : 'WhatsApp Direct Number Checker'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'Contact-এ Save না করেই অফিসিয়াল Click-to-Chat (wa.me) লিংকের মাধ্যমে WhatsApp খুলুন।'
            : 'Open a WhatsApp chat directly using the official Click-to-Chat (wa.me) link without saving the contact.'}
        </p>
      </header>

      <form onSubmit={handlePrepare} className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 space-y-4">
        <div>
          <label htmlFor="wa-phone-input" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            {isBn ? 'ফোন নম্বর' : 'Phone number'}
          </label>
          <input
            id="wa-phone-input"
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
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          {isBn ? 'অফিসিয়াল লিংক তৈরি করুন' : 'Prepare official link'}
        </button>
      </form>

      {analysis && analysis.valid && isSafeExternalUrl(analysis.whatsappUrl) && (
        <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-6 space-y-5">
          <div className="border-b border-[#1E2D45] pb-4">
            <p className="text-xs text-[#64748B]">
              {isBn ? 'আন্তর্জাতিক ফরম্যাট' : 'International format'} · {analysis.operator}
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
              {analysis.displayFormatted}
            </p>
            <p className="mt-2 font-mono text-xs text-[#94A3B8] break-all">
              {analysis.whatsappUrl}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href={analysis.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#16A34A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#15803D]"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {isBn ? 'WhatsApp চ্যাট খুলুন' : 'Open WhatsApp Chat'}
            </a>
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#151F30] px-4 text-sm font-medium text-[#E2E8F0] hover:bg-[#1E2A3F]"
            >
              {copied ? <Check className="h-4 w-4 text-[#4ADE80]" /> : <Copy className="h-4 w-4" />}
              {copied ? (isBn ? 'লিংক কপি হয়েছে' : 'Copied') : isBn ? 'লিংক কপি করুন' : 'Copy link'}
            </button>
          </div>

          <div className="border-t border-[#1E2D45] pt-4 space-y-3">
            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#94A3B8]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
              <p>
                {isBn
                  ? 'স্বচ্ছতার ঘোষণা: WhatsApp-এর গোপনীয়তা সীমাবদ্ধতার কারণে কোনো থার্ড-পার্টি অ্যাপ সরাসরি অ্যাকাউন্টের অস্তিত্ব নিশ্চিত করতে পারে না। তাই PORAN AI কখনো ভুয়া "Active/Found" স্ট্যাটাস দেখায় না। উপরের বাটন থেকে অফিসিয়াল WhatsApp খুলে আসল ফলাফল দেখুন।'
                  : 'Transparency notice: Due to WhatsApp privacy restrictions, third-party apps cannot silently verify account existence. PORAN AI never shows fake account statuses. Open the official link above to verify directly inside WhatsApp.'}
              </p>
            </div>

            <div className="pt-2">
              <p className="text-xs font-medium text-[#CBD5E1] mb-2">
                {isBn ? 'WhatsApp-এ যা দেখলেন তা সংরক্ষণ করুন (ঐচ্ছিক):' : 'Record your observed result (optional):'}
              </p>
              <div className="flex flex-wrap gap-2">
                {(['unknown', 'confirmed_found', 'confirmed_not_found'] as const).map((st) => {
                  const active = (currentObs?.status ?? 'unknown') === st;
                  const label =
                    st === 'unknown'
                      ? isBn ? 'অজানা (Unknown)' : 'Unknown'
                      : st === 'confirmed_found'
                        ? isBn ? 'WhatsApp-এ পাওয়া গেছে' : 'Found on WhatsApp'
                        : isBn ? 'নিবন্ধিত নয়' : 'Not on WhatsApp';
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      className={`min-h-[40px] rounded-lg border px-3.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399]'
                          : 'border-[#1E2D45] bg-[#151F30] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
