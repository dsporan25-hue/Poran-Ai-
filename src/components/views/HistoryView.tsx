import { useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import type { AppLanguage, HistoryKind, SearchHistoryItem } from '../../types';

interface HistoryViewProps {
  language: AppLanguage;
  items: SearchHistoryItem[];
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryView({
  language,
  items,
  onDeleteItem,
  onClearAll,
}: HistoryViewProps) {
  const isBn = language === 'bn';
  const [filterKind, setFilterKind] = useState<'all' | HistoryKind>('all');
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = items.filter((item) => {
    if (filterKind !== 'all' && item.kind !== filterKind) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.query.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ key: 'all' | HistoryKind; label: string }> = [
    { key: 'all', label: isBn ? 'সব' : 'All' },
    { key: 'phone', label: isBn ? 'নম্বর' : 'Phone' },
    { key: 'whatsapp', label: 'WhatsApp' },
    { key: 'imo', label: 'IMO' },
    { key: 'facebook', label: 'Facebook' },
    { key: 'scam', label: isBn ? 'স্ক্যাম' : 'Scam' },
    { key: 'caller', label: isBn ? 'কলার' : 'Caller' },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            {isBn ? 'সার্চ ও বিশ্লেষণ হিস্ট্রি' : 'Search History'}
          </h1>
          <p className="text-sm text-[#94A3B8]">
            {isBn
              ? 'আপনার সব স্থানীয় লুকআপ ও AI রিপোর্টের সংরক্ষিত তালিকা — যেকোনো সময় মুছে ফেলুন।'
              : 'All saved lookups and analysis summaries stored locally. Delete any record anytime.'}
          </p>
        </div>

        {items.length > 0 && (
          confirmClear ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="min-h-[40px] rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white hover:bg-[#B91C1C]"
              >
                {isBn ? 'নিশ্চিতভাবে সব মুছুন' : 'Confirm clear all'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] rounded-lg border border-[#1E2D45] px-3 text-xs text-[#CBD5E1] hover:bg-[#1A2538]"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#0F1623] px-4 text-xs font-medium text-[#F87171] hover:border-[#DC2626]/50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'সব হিস্ট্রি মুছুন' : 'Clear all history'}
            </button>
          )
        )}
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg bg-[#0F1623] p-1 border border-[#1E2D45]">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterKind(tab.key)}
              className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filterKind === tab.key
                  ? 'bg-[#1E2D45] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isBn ? 'হিস্ট্রি খুঁজুন...' : 'Search history...'}
            className="min-h-[40px] w-full rounded-lg border border-[#1E2D45] bg-[#0F1623] pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-8 text-center">
          <p className="text-sm text-[#94A3B8]">
            {isBn ? 'কোনো সার্চ হিস্ট্রি পাওয়া যায়নি।' : 'No search history records yet.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#1E2D45] rounded-2xl border border-[#1E2D45] bg-[#0F1623]">
          {filtered.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-4 p-4 md:p-5">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-mono text-sm font-semibold text-[#F8FAFC] break-all">
                  {item.query}
                </p>
                <p className="text-sm text-[#CBD5E1]">{item.summary}</p>
                <p className="font-mono text-xs text-[#64748B] tabular-nums">
                  {item.kind.toUpperCase()}
                  {item.riskLevel ? ` · ${item.riskLevel}` : ''}
                  {item.operator ? ` · ${item.operator}` : ''}
                  {' · '}
                  {new Date(item.createdAt).toLocaleString(isBn ? 'bn-BD' : 'en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDeleteItem(item.id)}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#1A2538] hover:text-[#F87171]"
                aria-label={isBn ? `হিস্ট্রি মুছুন: ${item.query}` : `Delete history item ${item.query}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
