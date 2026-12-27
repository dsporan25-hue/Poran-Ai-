import { useState } from 'react';
import {
  ExternalLink,
  MessageSquare,
  Phone,
  ShieldAlert,
  Smartphone,
  Youtube,
  Globe,
} from 'lucide-react';
import type { AppLanguage } from '../../types';
import { normalizePhoneNumber } from '../../utils/phone';

interface AndroidControlViewProps {
  language: AppLanguage;
}

export function AndroidControlView({ language }: AndroidControlViewProps) {
  const isBn = language === 'bn';
  const [phoneInput, setPhoneInput] = useState('');
  const [smsBody, setSmsBody] = useState('');
  const [confirmAction, setConfirmAction] = useState<'call' | 'sms' | null>(null);

  const normalized = normalizePhoneNumber(phoneInput);

  const safeLaunch = (url: string) => {
    const link = document.createElement('a');
    link.href = url;
    if (/^https?:\/\//i.test(url)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-[#F8FAFC]">
          <Smartphone className="h-6 w-6 text-[#10B981]" />
          {isBn ? 'মোবাইল কন্ট্রোল ও নিরাপদ শর্টকাট' : 'Android Mobile Control & Shortcuts'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'অনুমোদিত URI লিংক দিয়ে কল, SMS ও অ্যাপ প্রস্তুত করুন — কোনো কল বা মেসেজ আপনার অনুমতি ছাড়া পাঠানো হয় না।'
            : 'Prepare calls, SMS drafts, and supported app launches via approved OS intents with explicit confirmation.'}
        </p>
      </header>

      {/* Safe Call & SMS Preparation */}
      <section className="space-y-4 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5">
        <h2 className="text-sm font-semibold text-[#F8FAFC]">
          {isBn ? 'কল ও SMS প্রস্তুতি (অনুমতিসহ)' : 'Call & SMS Preparation'}
        </h2>
        <input
          type="tel"
          value={phoneInput}
          onChange={(e) => {
            setPhoneInput(e.target.value);
            setConfirmAction(null);
          }}
          placeholder={isBn ? 'ফোন নম্বর লিখুন (+8801...)' : 'Enter phone number (+8801...)'}
          className="min-h-[44px] w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
        />
        <textarea
          rows={2}
          value={smsBody}
          onChange={(e) => setSmsBody(e.target.value)}
          placeholder={isBn ? 'SMS খসড়া লিখুন (ঐচ্ছিক)...' : 'SMS draft message (optional)...'}
          className="w-full resize-none rounded-xl border border-[#1E2D45] bg-[#070B12] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
        />

        {confirmAction ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FBBF24]/40 bg-[#FBBF24]/10 p-3.5">
            <p className="text-xs text-[#FDE68A]">
              {confirmAction === 'call'
                ? isBn
                  ? `${normalized.e164} নম্বরে ডায়ালার খুলতে নিশ্চিত করুন।`
                  : `Confirm opening phone dialer for ${normalized.e164}.`
                : isBn
                  ? `${normalized.e164} নম্বরে SMS অ্যাপ খুলতে নিশ্চিত করুন।`
                  : `Confirm opening SMS draft for ${normalized.e164}.`}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (confirmAction === 'call') {
                    safeLaunch(`tel:${normalized.e164}`);
                  } else {
                    const body = encodeURIComponent(smsBody.trim());
                    safeLaunch(`sms:${normalized.e164}${body ? `?body=${body}` : ''}`);
                  }
                  setConfirmAction(null);
                }}
                className="min-h-[38px] rounded-lg bg-[#10B981] px-4 text-xs font-semibold text-[#042F2E]"
              >
                {isBn ? 'হ্যাঁ, খুলুন' : 'Confirm & open'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="min-h-[38px] rounded-lg border border-[#1E2D45] px-3 text-xs text-[#CBD5E1]"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!normalized.valid}
              onClick={() => setConfirmAction('call')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-[#042F2E] disabled:opacity-40"
            >
              <Phone className="h-4 w-4" />
              {isBn ? 'ডায়ালার খুলুন' : 'Prepare call'}
            </button>
            <button
              type="button"
              disabled={!normalized.valid}
              onClick={() => setConfirmAction('sms')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#2F4361] bg-[#151F30] px-4 text-sm font-medium text-[#F8FAFC] disabled:opacity-40"
            >
              <MessageSquare className="h-4 w-4 text-[#34D399]" />
              {isBn ? 'SMS প্রস্তুত করুন' : 'Prepare SMS'}
            </button>
          </div>
        )}
      </section>

      {/* Supported Web/App Launchers */}
      <section className="space-y-3 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5">
        <h2 className="text-sm font-semibold text-[#F8FAFC]">
          {isBn ? 'অ্যাপ শর্টকাট (Supported Links)' : 'Quick App Launchers'}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: 'YouTube', url: 'https://www.youtube.com', Icon: Youtube },
            { label: 'Google Search', url: 'https://www.google.com', Icon: Globe },
            { label: 'WhatsApp Web', url: 'https://web.whatsapp.com', Icon: ExternalLink },
          ].map(({ label, url, Icon }) => (
            <button
              key={label}
              type="button"
              onClick={() => safeLaunch(url)}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#1E2D45] bg-[#151F30] px-4 text-sm font-medium text-[#E2E8F0] hover:border-[#10B981]/50"
            >
              <Icon className="h-4 w-4 text-[#34D399]" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Honest Native Android Boundary Notice */}
      <section className="space-y-2 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5">
        <div className="flex items-center gap-2 text-[#FBBF24]">
          <ShieldAlert className="h-5 w-5" />
          <h2 className="text-sm font-semibold">
            {isBn ? 'Native Android সিস্টেম নিয়ন্ত্রণ (সত্য অবস্থা)' : 'Native Android OS Controls (Honest Status)'}
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-[#94A3B8]">
          {isBn
            ? 'ওয়েব/PWA ভার্সন থেকে Wi-Fi, Bluetooth টগল, Android AlarmManager, AccessibilityService অটোমেশন বা ইনস্টল করা অ্যাপের প্রাইভেট ডেটা পরিবর্তন করা সম্ভব নয় এবং ব্রাউজার তা ব্লক করে। এই কাজগুলো শুধুমাত্র স্বাক্ষরিত Native Android APK-তে ব্যবহারকারীর স্পষ্ট অনুমতিসহ কাজ করবে।'
            : 'Web browsers cannot toggle Wi-Fi/Bluetooth, set OS AlarmManager alarms, run AccessibilityService automation, or control private app screens. Those capabilities require a native Android APK with explicit user approval.'}
        </p>
      </section>
    </div>
  );
}
