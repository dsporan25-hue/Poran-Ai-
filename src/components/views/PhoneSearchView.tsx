import { FormEvent, useState } from 'react';
import {
  Ban,
  ClipboardPaste,
  Copy,
  ExternalLink,
  MessageSquare,
  PhoneCall,
  Search,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import type {
  AppLanguage,
  BlacklistEntry,
  LocalContact,
  NavView,
  PermissionKey,
  PhoneAnalysis,
} from '../../types';
import { normalizePhoneNumber } from '../../utils/phone';

interface PhoneSearchViewProps {
  language: AppLanguage;
  contacts: LocalContact[];
  blacklist: BlacklistEntry[];
  onRecordHistory: (entry: {
    kind: 'phone';
    query: string;
    summary: string;
    operator?: string;
    matchedContactName?: string;
    isBlacklisted?: boolean;
  }) => void;
  onAddBlacklist: (entry: {
    e164: string;
    displayPhone: string;
    label: string;
    reason: string;
    category: BlacklistEntry['category'];
  }) => void;
  onJumpToChecker: (view: NavView, phone: string) => void;
  onRequestPermission: (
    key: PermissionKey,
    callbacks?: { onGranted?: () => void; onDenied?: () => void }
  ) => void;
  sharedPhone: string;
  onSharedPhoneChange: (val: string) => void;
}

export function PhoneSearchView({
  language,
  contacts,
  blacklist,
  onRecordHistory,
  onAddBlacklist,
  onJumpToChecker,
  onRequestPermission,
  sharedPhone,
  onSharedPhoneChange,
}: PhoneSearchViewProps) {
  const isBn = language === 'bn';
  const [countryCode, setCountryCode] = useState('880');
  const [analysis, setAnalysis] = useState<PhoneAnalysis | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [flagReason, setFlagReason] = useState('');
  const [flaggedNotice, setFlaggedNotice] = useState(false);

  const matchedContact = analysis?.valid
    ? contacts.find((c) => c.e164 === analysis.e164)
    : undefined;

  const matchedBlacklist = analysis?.valid
    ? blacklist.find((b) => b.e164 === analysis.e164)
    : undefined;

  const runSearch = (raw: string) => {
    setErrorMsg('');
    setFlaggedNotice(false);
    const res = normalizePhoneNumber(raw, countryCode);
    if (!res.valid) {
      setAnalysis(null);
      setErrorMsg(
        res.errorKey === 'empty'
          ? isBn
            ? 'একটি ফোন নম্বর লিখুন।'
            : 'Please enter a phone number.'
          : res.errorKey === 'too_short'
            ? isBn
              ? 'নম্বরটি খুব ছোট। সঠিক দেশের কোডসহ সম্পূর্ণ নম্বর লিখুন।'
              : 'Number is too short. Enter the full number including country code.'
            : isBn
              ? 'অবৈধ নম্বর ফরম্যাট। শুধুমাত্র সংখ্যা ও + ব্যবহার করুন।'
              : 'Invalid phone number format. Use digits and optional leading +.'
      );
      return;
    }
    setAnalysis(res);
    const contact = contacts.find((c) => c.e164 === res.e164);
    const bl = blacklist.find((b) => b.e164 === res.e164);
    onRecordHistory({
      kind: 'phone',
      query: res.e164,
      summary: bl
        ? isBn
          ? `ব্ল্যাকলিস্টেড নম্বর (${bl.reportCount} রিপোর্ট)`
          : `Blacklisted number (${bl.reportCount} reports)`
        : contact
          ? isBn
            ? `Contacts-এ মিল: ${contact.name}`
            : `Matched contact: ${contact.name}`
          : isBn
            ? 'Unknown Number — Contacts-এ পাওয়া যায়নি'
            : 'Unknown Number — not in local contacts',
      operator: res.operator,
      matchedContactName: contact?.name,
      isBlacklisted: Boolean(bl),
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(sharedPhone);
  };

  const handlePaste = () => {
    onRequestPermission('clipboard', {
      onGranted: async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text) {
            onSharedPhoneChange(text.trim());
          }
        } catch {
          // User denied or clipboard empty
        }
      },
    });
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore copy failure
    }
  };

  const handleBlacklistSubmit = () => {
    if (!analysis?.valid) return;
    onAddBlacklist({
      e164: analysis.e164,
      displayPhone: analysis.displayFormatted,
      label: matchedContact?.name || (isBn ? 'অচেনা সন্দেহজনক নম্বর' : 'Unknown suspicious number'),
      reason:
        flagReason.trim() ||
        (isBn ? 'ফোন নম্বর সার্চ থেকে রিপোর্ট করা হয়েছে' : 'Reported from Phone Search'),
      category: 'scam',
    });
    setFlagReason('');
    setFlaggedNotice(true);
  };

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'ফোন নম্বর সার্চ সিস্টেম' : 'Phone Number Search'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'বাংলাদেশি ও আন্তর্জাতিক নম্বর স্বয়ংক্রিয়ভাবে ফরম্যাট করে আপনার স্থানীয় Contacts ও Blacklist-এর সঙ্গে মিলিয়ে দেখুন।'
            : 'Normalize Bangladesh and international numbers, detect operators, and match strictly against your local Contacts and Blacklist.'}
        </p>
      </header>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
          <div>
            <label htmlFor="country-code" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              {isBn ? 'ডিফল্ট দেশের কোড' : 'Default country'}
            </label>
            <select
              id="country-code"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC] focus:border-[#10B981] focus:outline-none"
            >
              <option value="880">+880 (BD)</option>
              <option value="91">+91 (IN)</option>
              <option value="966">+966 (KSA)</option>
              <option value="971">+971 (UAE)</option>
              <option value="60">+60 (MY)</option>
              <option value="44">+44 (UK)</option>
              <option value="1">+1 (US/CA)</option>
            </select>
          </div>
          <div>
            <label htmlFor="phone-search-input" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              {isBn ? 'ফোন নম্বর (বাংলা বা ইংরেজি অঙ্ক)' : 'Phone number'}
            </label>
            <div className="flex gap-2">
              <input
                id="phone-search-input"
                type="tel"
                value={sharedPhone}
                onChange={(e) => onSharedPhoneChange(e.target.value)}
                placeholder="017XXXXXXXX or +88017XXXXXXXX"
                className="min-h-[48px] flex-1 rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 font-mono text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
              />
              <button
                type="button"
                onClick={handlePaste}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#1E2D45] bg-[#151F30] text-[#CBD5E1] hover:border-[#2F4361] hover:text-white"
                aria-label={isBn ? 'ক্লিপবোর্ড থেকে পেস্ট' : 'Paste from clipboard'}
              >
                <ClipboardPaste className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <p className="text-sm text-[#F87171]" role="alert">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#10B981] px-6 py-2.5 text-sm font-semibold text-[#042F2E] transition-colors hover:bg-[#34D399] whitespace-nowrap shrink-0"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {isBn ? 'নম্বর যাচাই করুন' : 'Verify number'}
          </button>
          <span className="text-xs text-[#64748B]">
            {isBn
              ? 'কোনো নম্বর অনুমতি ছাড়া অনলাইনে আপলোড হয় না'
              : 'Numbers are normalized and matched locally on your device'}
          </span>
        </div>
      </form>

      {analysis && analysis.valid && (
        <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1E2D45] pb-5">
            <div>
              <p className="font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                {analysis.displayFormatted}
              </p>
              <p className="mt-1 text-xs text-[#94A3B8] font-mono">
                E.164: {analysis.e164} · {analysis.countryName} · {analysis.operator}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(analysis.e164)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#151F30] px-3.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#1E2A3F]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {copied ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি করুন' : 'Copy'}
            </button>
          </div>

          {/* Match Summary */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="border-b border-[#1E2D45] pb-4 md:border-b-0 md:border-r md:pr-6">
              <div className="flex items-center gap-2.5">
                {matchedContact ? (
                  <UserCheck className="h-5 w-5 text-[#4ADE80]" aria-hidden="true" />
                ) : (
                  <UserX className="h-5 w-5 text-[#94A3B8]" aria-hidden="true" />
                )}
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  {matchedContact
                    ? isBn
                      ? `পরিচিত Contact: ${matchedContact.name}`
                      : `Known Contact: ${matchedContact.name}`
                    : isBn
                      ? 'Unknown Number'
                      : 'Unknown Number'}
                </h2>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                {matchedContact
                  ? matchedContact.note ||
                    (isBn ? 'আপনার স্থানীয় Contacts তালিকায় সংরক্ষিত।' : 'Saved in your local Contacts list.')
                  : isBn
                    ? 'আপনার স্থানীয় Contacts-এ এই নম্বরটি পাওয়া যায়নি। PORAN AI কখনো কারও অপ্রকাশিত ব্যক্তিগত পরিচয় বানিয়ে দেখায় না।'
                    : 'Not found in your local Contacts. PORAN AI never fabricates hidden owner names.'}
              </p>
            </div>

            <div className="md:pl-2">
              <div className="flex items-center gap-2.5">
                <ShieldAlert
                  className={`h-5 w-5 ${matchedBlacklist ? 'text-[#F87171]' : 'text-[#64748B]'}`}
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  {matchedBlacklist
                    ? isBn
                      ? `ব্ল্যাকলিস্টে রয়েছে · ${matchedBlacklist.reportCount} বার রিপোর্ট`
                      : `Blacklisted · ${matchedBlacklist.reportCount} report(s)`
                    : isBn
                      ? 'ব্ল্যাকলিস্টে নেই'
                      : 'Not in personal blacklist'}
                </h2>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                {matchedBlacklist
                  ? matchedBlacklist.reason
                  : isBn
                    ? 'সন্দেহজনক মনে হলে নিচ থেকে আপনার ব্যক্তিগত ব্ল্যাকলিস্টে যুক্ত করুন।'
                    : 'If this caller behaves suspiciously, add them to your personal blacklist below.'}
              </p>
            </div>
          </div>

          {/* Direct Actions */}
          <div className="flex flex-wrap gap-3 border-t border-[#1E2D45] pt-5">
            <button
              type="button"
              onClick={() => onJumpToChecker('whatsapp', analysis.e164)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#151F30] border border-[#1E2D45] px-4 text-sm font-medium text-[#F8FAFC] hover:border-[#2F4361]"
            >
              <MessageSquare className="h-4 w-4 text-[#4ADE80]" aria-hidden="true" />
              {isBn ? 'WhatsApp চেক' : 'WhatsApp Check'}
            </button>
            <button
              type="button"
              onClick={() => onJumpToChecker('imo', analysis.e164)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#151F30] border border-[#1E2D45] px-4 text-sm font-medium text-[#F8FAFC] hover:border-[#2F4361]"
            >
              <ExternalLink className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />
              {isBn ? 'IMO চেক' : 'IMO Check'}
            </button>
            <a
              href={analysis.telUrl}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2D45] px-4 text-sm font-medium text-[#CBD5E1] hover:bg-[#151F30] hover:text-white"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              {isBn ? 'ডায়ালারে খুলুন' : 'Open dialer'}
            </a>
          </div>

          {/* Add to Blacklist inline */}
          <div className="border-t border-[#1E2D45] pt-5 space-y-3">
            <label htmlFor="flag-reason" className="block text-xs font-medium text-[#94A3B8]">
              {isBn ? 'সন্দেহজনক কারণ লিখে ব্ল্যাকলিস্টে যুক্ত করুন' : 'Flag and add to personal blacklist'}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="flag-reason"
                type="text"
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                placeholder={isBn ? 'যেমন: বিকাশে টাকা দাবি, OTP চেয়েছে...' : 'e.g., Asked for OTP or urgent bKash transfer'}
                className="min-h-[44px] flex-1 rounded-lg border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleBlacklistSubmit}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#10B981] px-4 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] whitespace-nowrap shrink-0"
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                {isBn ? 'ব্ল্যাকলিস্টে যোগ করুন' : 'Add to Blacklist'}
              </button>
            </div>
            {flaggedNotice && (
              <p className="text-xs text-[#4ADE80]">
                {isBn
                  ? 'নম্বরটি আপনার ব্যক্তিগত ব্ল্যাকলিস্টে সংরক্ষিত হয়েছে।'
                  : 'Number saved to your personal blacklist.'}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
