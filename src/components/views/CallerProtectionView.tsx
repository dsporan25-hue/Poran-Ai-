import { FormEvent, useRef, useState } from 'react';
import {
  Info,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import type {
  AppLanguage,
  BlacklistEntry,
  LocalContact,
  PermissionKey,
} from '../../types';
import { normalizePhoneNumber } from '../../utils/phone';
import { createId, parseCsvContacts, parseVCardContacts } from '../../utils/storage';

interface CallerProtectionViewProps {
  language: AppLanguage;
  contacts: LocalContact[];
  blacklist: BlacklistEntry[];
  repeatAlertThreshold: number;
  onAddContacts: (items: LocalContact[]) => void;
  onDeleteContact: (id: string) => void;
  onRecordHistory: (entry: {
    kind: 'caller';
    query: string;
    summary: string;
    operator?: string;
    matchedContactName?: string;
    isBlacklisted?: boolean;
  }) => void;
  onRequestPermission: (
    key: PermissionKey,
    callbacks?: { onGranted?: () => void; onDenied?: () => void }
  ) => void;
}

export function CallerProtectionView({
  language,
  contacts,
  blacklist,
  repeatAlertThreshold,
  onAddContacts,
  onDeleteContact,
  onRecordHistory,
  onRequestPermission,
}: CallerProtectionViewProps) {
  const isBn = language === 'bn';
  const [callerInput, setCallerInput] = useState('');
  const [checkResult, setCheckResult] = useState<{
    e164: string;
    display: string;
    operator: string;
    contact?: LocalContact;
    blacklisted?: BlacklistEntry;
    repeatAlert: boolean;
  } | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [formMsg, setFormMsg] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleScreenCaller = (e: FormEvent) => {
    e.preventDefault();
    const res = normalizePhoneNumber(callerInput);
    if (!res.valid) {
      setCheckResult(null);
      setFormMsg(
        isBn
          ? 'সঠিক ইনকামিং নম্বর লিখুন।'
          : 'Enter a valid incoming phone number.'
      );
      return;
    }
    setFormMsg('');
    const contact = contacts.find((c) => c.e164 === res.e164);
    const blacklisted = blacklist.find((b) => b.e164 === res.e164);
    const repeatAlert = Boolean(
      blacklisted && blacklisted.reportCount >= repeatAlertThreshold
    );
    setCheckResult({
      e164: res.e164,
      display: res.displayFormatted,
      operator: res.operator,
      contact,
      blacklisted,
      repeatAlert,
    });
    onRecordHistory({
      kind: 'caller',
      query: res.e164,
      operator: res.operator,
      matchedContactName: contact?.name,
      isBlacklisted: Boolean(blacklisted),
      summary: blacklisted
        ? repeatAlert
          ? isBn
            ? `সতর্কতা! পুনরাবৃত্ত স্প্যাম/ব্ল্যাকলিস্ট নম্বর (${blacklisted.reportCount} বার)`
            : `Alert! Repeat spam/blacklisted caller (${blacklisted.reportCount} reports)`
          : isBn
            ? 'ব্ল্যাকলিস্টেড কলার'
            : 'Blacklisted caller'
        : contact
          ? isBn
            ? `পরিচিত কলার: ${contact.name}`
            : `Known caller: ${contact.name}`
          : isBn
            ? 'Unknown Caller — Contacts-এ নেই'
            : 'Unknown Caller — not in contacts',
    });
  };

  const handleAddContact = (e: FormEvent) => {
    e.preventDefault();
    const name = contactName.trim();
    const res = normalizePhoneNumber(contactPhone);
    if (!name || !res.valid) {
      setImportMsg(
        isBn
          ? 'নাম এবং সঠিক ফোন নম্বর উভয়ই লিখুন।'
          : 'Enter both a valid name and phone number.'
      );
      return;
    }
    onAddContacts([
      {
        id: createId('cnt'),
        name,
        rawPhone: contactPhone.trim(),
        e164: res.e164,
        createdAt: new Date().toISOString(),
      },
    ]);
    setContactName('');
    setContactPhone('');
    setImportMsg(
      isBn ? `${name} স্থানীয় Contacts-এ সংরক্ষিত হয়েছে।` : `${name} saved to local contacts.`
    );
  };

  const handleDeviceContactPicker = () => {
    onRequestPermission('contacts', {
      onGranted: async () => {
        const nav = navigator as Navigator & {
          contacts?: {
            select: (
              props: string[],
              opts: { multiple: boolean }
            ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
          };
        };
        if (!nav.contacts?.select) return;
        try {
          const picked = await nav.contacts.select(['name', 'tel'], { multiple: true });
          const mapped: LocalContact[] = [];
          for (const item of picked) {
            const name = item.name?.[0]?.trim();
            const rawTel = item.tel?.[0]?.trim();
            if (!name || !rawTel) continue;
            const norm = normalizePhoneNumber(rawTel);
            if (!norm.valid) continue;
            mapped.push({
              id: createId('cnt'),
              name,
              rawPhone: rawTel,
              e164: norm.e164,
              createdAt: new Date().toISOString(),
            });
          }
          if (mapped.length > 0) {
            onAddContacts(mapped);
            setImportMsg(
              isBn
                ? `${mapped.length}টি Contact স্থানীয়ভাবে যুক্ত হয়েছে।`
                : `${mapped.length} contact(s) imported locally.`
            );
          }
        } catch {
          setImportMsg(
            isBn ? 'Contact নির্বাচন বাতিল করা হয়েছে।' : 'Contact selection cancelled.'
          );
        }
      },
    });
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const imported = file.name.toLowerCase().endsWith('.vcf')
        ? parseVCardContacts(text)
        : parseCsvContacts(text);
      if (imported.length === 0) {
        setImportMsg(
          isBn
            ? 'ফাইলে কোনো বৈধ Contact পাওয়া যায়নি (CSV ফরম্যাট: Name,Phone)।'
            : 'No valid contacts found in file (CSV format: Name,Phone).'
        );
        return;
      }
      onAddContacts(imported);
      setImportMsg(
        isBn
          ? `${imported.length}টি Contact সম্পূর্ণ অফলাইনে আমদানি হয়েছে।`
          : `${imported.length} contact(s) imported locally (never uploaded).`
      );
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'অচেনা কলার সুরক্ষা' : 'Unknown Caller Protection'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'স্থানীয় Contacts, ব্যক্তিগত Spam List এবং Blacklist মিলিয়ে কলার যাচাই করুন। PORAN AI কখনো কল রেকর্ড করে না।'
            : 'Match callers locally against your personal Contacts, Spam List, and Blacklist. PORAN AI never records calls.'}
        </p>
      </header>

      {/* Incoming Caller Check */}
      <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#F8FAFC]">
          {isBn ? 'ইনকামিং কলার স্ক্রিনিং চেক' : 'Screen incoming caller number'}
        </h2>
        <form onSubmit={handleScreenCaller} className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="caller-check-input" className="sr-only">
            {isBn ? 'কলার নম্বর' : 'Caller number'}
          </label>
          <input
            id="caller-check-input"
            type="tel"
            value={callerInput}
            onChange={(e) => setCallerInput(e.target.value)}
            placeholder="017XXXXXXXX or +88017XXXXXXXX"
            className="min-h-[48px] flex-1 rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 font-mono text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] whitespace-nowrap shrink-0"
          >
            {isBn ? 'স্ক্রিনিং করুন' : 'Screen number'}
          </button>
        </form>
        {formMsg && <p className="text-xs text-[#F87171]">{formMsg}</p>}

        {checkResult && (
          <div
            className={`rounded-xl border p-4 ${
              checkResult.blacklisted
                ? 'border-[#DC2626]/60 bg-[#DC2626]/10'
                : checkResult.contact
                  ? 'border-[#16A34A]/50 bg-[#16A34A]/10'
                  : 'border-[#2F4361] bg-[#151F30]'
            }`}
          >
            <div className="flex items-start gap-3">
              {checkResult.blacklisted ? (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#F87171]" />
              ) : checkResult.contact ? (
                <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#4ADE80]" />
              ) : (
                <UserX className="mt-0.5 h-5 w-5 shrink-0 text-[#94A3B8]" />
              )}
              <div className="space-y-1">
                <p className="font-mono text-lg font-semibold text-[#F8FAFC] tabular-nums">
                  {checkResult.display}
                </p>
                <p className="text-sm text-[#E2E8F0]">
                  {checkResult.blacklisted
                    ? checkResult.repeatAlert
                      ? isBn
                        ? `সতর্কতা! এই নম্বরটি ${checkResult.blacklisted.reportCount} বার রিপোর্ট করা হয়েছে।`
                        : `Repeat Caller Warning — reported ${checkResult.blacklisted.reportCount} times.`
                      : isBn
                        ? `ব্যক্তিগত ব্ল্যাকলিস্টে আছে: ${checkResult.blacklisted.reason}`
                        : `In personal blacklist: ${checkResult.blacklisted.reason}`
                    : checkResult.contact
                      ? isBn
                        ? `পরিচিত Contact: ${checkResult.contact.name}`
                        : `Known Contact: ${checkResult.contact.name}`
                      : isBn
                        ? 'Unknown Caller — আপনার Contacts বা ব্ল্যাকলিস্টে নেই।'
                        : 'Unknown Caller — not found in your Contacts or Blacklist.'}
                </p>
                <p className="text-xs text-[#94A3B8] font-mono">{checkResult.operator}</p>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2.5 border-t border-[#1E2D45] pt-3 text-xs leading-relaxed text-[#94A3B8]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
          <p>
            {isBn
              ? 'Android Call Screening সীমাবদ্ধতা: ওয়েব/PWA ব্রাউজার থেকে আসল সেলুলার ইনকামিং কল স্বয়ংক্রিয়ভাবে ব্লক করা যায় না। Native Android-এ এর জন্য ROLE_CALL_SCREENING অনুমতি প্রয়োজন।'
              : 'Platform note: Web/PWA apps cannot intercept live cellular calls. Real-time screening requires native Android ROLE_CALL_SCREENING permission.'}
          </p>
        </div>
      </section>

      {/* Local Contacts Manager */}
      <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              {isBn ? 'আমার স্থানীয় Contacts' : 'Local Contacts'} ({contacts.length})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {isBn
                ? 'শুধুমাত্র এই ডিভাইসে সংরক্ষিত থাকে — কোনো সার্ভারে আপলোড করা হয় না।'
                : 'Stored strictly on this device — never uploaded to any server.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.vcf,text/csv,text/vcard"
              className="hidden"
              onChange={(e) => {
                handleImportFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={handleDeviceContactPicker}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#151F30] px-3.5 text-xs font-medium text-[#E2E8F0] hover:border-[#2F4361]"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'ফোন থেকে নিন' : 'Pick from device'}
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#151F30] px-3.5 text-xs font-medium text-[#E2E8F0] hover:border-[#2F4361]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'CSV / .vcf ইমপোর্ট' : 'Import CSV / .vcf'}
            </button>
          </div>
        </div>

        <form onSubmit={handleAddContact} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input
            type="text"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder={isBn ? 'নাম (যেমন: রহিম ভাই)' : 'Contact name'}
            className="min-h-[44px] rounded-lg border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
          <input
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="min-h-[44px] rounded-lg border border-[#1E2D45] bg-[#070B12] px-3.5 font-mono text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#151F30] border border-[#2F4361] px-4 text-sm font-medium text-[#F8FAFC] hover:bg-[#1E2A3F] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {isBn ? 'যোগ করুন' : 'Add'}
          </button>
        </form>

        {importMsg && <p className="text-xs text-[#94A3B8]">{importMsg}</p>}

        {contacts.length === 0 ? (
          <p className="border-t border-[#1E2D45] pt-5 text-sm text-[#64748B]">
            {isBn
              ? 'এখনো কোনো স্থানীয় Contact যোগ করা হয়নি। উপরের ফর্ম বা CSV/.vcf ফাইল থেকে যোগ করুন।'
              : 'No local contacts saved yet. Add manually or import a CSV / .vcf file above.'}
          </p>
        ) : (
          <div className="divide-y divide-[#1E2D45] border-t border-[#1E2D45]">
            {contacts.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F8FAFC] truncate">{c.name}</p>
                  <p className="font-mono text-xs text-[#94A3B8] tabular-nums">{c.e164}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteContact(c.id)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#1A2538] hover:text-[#F87171]"
                  aria-label={isBn ? `Contact মুছুন: ${c.name}` : `Delete contact ${c.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
