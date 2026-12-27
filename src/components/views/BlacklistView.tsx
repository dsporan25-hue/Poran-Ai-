import { FormEvent, useState } from 'react';
import { Ban, Plus, Search, Trash2 } from 'lucide-react';
import type { AppLanguage, BlacklistEntry } from '../../types';
import { normalizePhoneNumber } from '../../utils/phone';

interface BlacklistViewProps {
  language: AppLanguage;
  entries: BlacklistEntry[];
  onAdd: (entry: {
    e164: string;
    displayPhone: string;
    label: string;
    reason: string;
    category: BlacklistEntry['category'];
  }) => void;
  onIncrementReport: (id: string) => void;
  onRemove: (id: string) => void;
}

export function BlacklistView({
  language,
  entries,
  onAdd,
  onIncrementReport,
  onRemove,
}: BlacklistViewProps) {
  const isBn = language === 'bn';
  const [phone, setPhone] = useState('');
  const [label, setLabel] = useState('');
  const [reason, setReason] = useState('');
  const [category, setCategory] = useState<BlacklistEntry['category']>('scam');
  const [filterText, setFilterText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const res = normalizePhoneNumber(phone);
    if (!res.valid) {
      setErrorMsg(
        isBn ? 'বৈধ ফোন নম্বর লিখুন।' : 'Please enter a valid phone number.'
      );
      return;
    }
    setErrorMsg('');
    onAdd({
      e164: res.e164,
      displayPhone: res.displayFormatted,
      label: label.trim() || (isBn ? 'অচেনা নম্বর' : 'Unknown caller'),
      reason:
        reason.trim() ||
        (isBn ? 'সন্দেহজনক আচরণ' : 'Suspicious activity'),
      category,
    });
    setPhone('');
    setLabel('');
    setReason('');
  };

  const filtered = entries.filter((entry) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.e164.toLowerCase().includes(q) ||
      entry.label.toLowerCase().includes(q) ||
      entry.reason.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'ব্যক্তিগত ব্ল্যাকলিস্ট ও স্প্যাম তালিকা' : 'Personal Blacklist'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'সন্দেহজনক ও প্রতারক নম্বরগুলো আপনার ডিভাইসেই নিরাপদে ব্ল্যাকলিস্ট করে রাখুন।'
            : 'Maintain your private blacklist and repeat-report counts locally on this device.'}
        </p>
      </header>

      <form onSubmit={handleAdd} className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label htmlFor="bl-phone" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              {isBn ? 'ফোন নম্বর' : 'Phone number'}
            </label>
            <input
              id="bl-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="min-h-[44px] w-full rounded-lg border border-[#1E2D45] bg-[#070B12] px-3.5 font-mono text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="bl-label" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              {isBn ? 'পরিচয় / লেবেল (ঐচ্ছিক)' : 'Label (optional)'}
            </label>
            <input
              id="bl-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={isBn ? 'যেমন: ভুয়া বিকাশ কল' : 'e.g., Fake bKash call'}
              className="min-h-[44px] w-full rounded-lg border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_180px_auto]">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={isBn ? 'কারণ লিখুন (OTP চেয়েছে, হুমকি, স্প্যাম...)' : 'Reason (OTP request, scam, spam...)'}
            aria-label={isBn ? 'কারণ' : 'Reason'}
            className="min-h-[44px] rounded-lg border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as BlacklistEntry['category'])}
            aria-label={isBn ? 'ধরন' : 'Category'}
            className="min-h-[44px] rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC] focus:border-[#10B981] focus:outline-none"
          >
            <option value="scam">{isBn ? 'প্রতারণা (Scam)' : 'Scam'}</option>
            <option value="spam">{isBn ? 'স্প্যাম (Spam)' : 'Spam'}</option>
            <option value="harassment">{isBn ? 'হয়রানি' : 'Harassment'}</option>
            <option value="fake-id">{isBn ? 'ভুয়া পরিচয়' : 'Fake Identity'}</option>
            <option value="other">{isBn ? 'অন্যান্য' : 'Other'}</option>
          </select>
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#10B981] px-5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] whitespace-nowrap shrink-0"
          >
            <Ban className="h-4 w-4" aria-hidden="true" />
            {isBn ? 'ব্লক করুন' : 'Block number'}
          </button>
        </div>

        {errorMsg && <p className="text-xs text-[#F87171]">{errorMsg}</p>}
      </form>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#94A3B8]">
            {isBn ? 'সংরক্ষিত ব্ল্যাকলিস্ট' : 'Blocked numbers'} ({filtered.length})
          </h2>
          {entries.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={isBn ? 'নম্বর বা কারণ খুঁজুন...' : 'Filter blacklist...'}
                className="min-h-[40px] w-full rounded-lg border border-[#1E2D45] bg-[#0F1623] pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
              />
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-8 text-center">
            <p className="text-sm text-[#94A3B8]">
              {entries.length === 0
                ? isBn
                  ? 'আপনার ব্ল্যাকলিস্ট এখনো খালি।'
                  : 'Your blacklist is currently empty.'
                : isBn
                  ? 'খুঁজে পাওয়া যায়নি।'
                  : 'No matching blacklisted numbers.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#1E2D45] rounded-2xl border border-[#1E2D45] bg-[#0F1623]">
            {filtered.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4 md:p-5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-mono text-base font-semibold text-[#F8FAFC] tabular-nums">
                    {entry.displayPhone}
                  </p>
                  <p className="text-sm text-[#CBD5E1]">
                    {entry.label} · {entry.reason}
                  </p>
                  <p className="font-mono text-xs text-[#64748B] tabular-nums">
                    {entry.category} · {entry.reportCount} {isBn ? 'বার রিপোর্ট' : 'report(s)'} ·{' '}
                    {new Date(entry.updatedAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-US')}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onIncrementReport(entry.id)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1E2D45] bg-[#151F30] px-3 text-xs font-medium text-[#E2E8F0] hover:border-[#2F4361]"
                    aria-label={isBn ? `আবার রিপোর্ট করুন: ${entry.displayPhone}` : `Report again ${entry.displayPhone}`}
                  >
                    <Plus className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
                    {isBn ? 'পুনরায় রিপোর্ট' : 'Report again'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(entry.id)}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#1A2538] hover:text-[#F87171]"
                    aria-label={isBn ? `ব্ল্যাকলিস্ট থেকে সরান: ${entry.displayPhone}` : `Remove ${entry.displayPhone}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
