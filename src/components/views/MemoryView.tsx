import { useMemo, useState } from 'react';
import { Brain, Edit3, Plus, Search, Trash2, Check, X } from 'lucide-react';
import type { AppLanguage, MemoryCategory, MemoryItem } from '../../types';
import {
  isDuplicateMemory,
  normalizeMemoryContent,
  normalizeMemoryTags,
} from '../../utils/memory';
import { createId } from '../../utils/storage';

interface MemoryViewProps {
  language: AppLanguage;
  memories: MemoryItem[];
  enableInjection: boolean;
  onToggleInjection: (next: boolean) => void;
  onSaveMemories: (next: MemoryItem[]) => void;
}

const CATEGORIES: Array<{ id: MemoryCategory; bn: string; en: string }> = [
  { id: 'preference', bn: 'পছন্দ', en: 'Preference' },
  { id: 'instruction', bn: 'নির্দেশনা', en: 'Instruction' },
  { id: 'fact', bn: 'গুরুত্বপূর্ণ তথ্য', en: 'Key Fact' },
  { id: 'note', bn: 'ব্যক্তিগত নোট', en: 'Personal Note' },
  { id: 'project', bn: 'প্রজেক্ট/কাজ', en: 'Project / Task' },
];

export function MemoryView({
  language,
  memories,
  enableInjection,
  onToggleInjection,
  onSaveMemories,
}: MemoryViewProps) {
  const isBn = language === 'bn';
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<MemoryCategory | 'all'>('all');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('preference');
  const [newTags, setNewTags] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return memories.filter((m) => {
      if (filterCat !== 'all' && m.category !== filterCat) return false;
      if (!q) return true;
      return (
        m.content.toLowerCase().includes(q) ||
        m.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [filterCat, memories, search]);

  const handleAdd = () => {
    const clean = normalizeMemoryContent(newContent);
    if (!clean) {
      setErrorMsg(isBn ? 'মেমোরিতে সংরক্ষণের জন্য কিছু লিখুন।' : 'Enter a memory to save.');
      return;
    }
    if (isDuplicateMemory(memories, clean)) {
      setErrorMsg(
        isBn ? 'এই তথ্যটি ইতিমধ্যেই সংরক্ষিত আছে।' : 'This memory is already saved.'
      );
      return;
    }
    const now = new Date().toISOString();
    const item: MemoryItem = {
      id: createId('mem'),
      category: newCategory,
      content: clean,
      tags: normalizeMemoryTags(newTags),
      createdAt: now,
      updatedAt: now,
    };
    onSaveMemories([item, ...memories]);
    setNewContent('');
    setNewTags('');
    setErrorMsg(null);
  };

  const handleSaveEdit = (id: string) => {
    const clean = normalizeMemoryContent(editDraft);
    if (!clean) return;
    onSaveMemories(
      memories.map((m) =>
        m.id === id ? { ...m, content: clean, updatedAt: new Date().toISOString() } : m
      )
    );
    setEditingId(null);
    setEditDraft('');
  };

  const catLabel = (cat: MemoryCategory) => {
    const found = CATEGORIES.find((c) => c.id === cat);
    return found ? (isBn ? found.bn : found.en) : cat;
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-[#F8FAFC]">
            <Brain className="h-6 w-6 text-[#10B981]" aria-hidden="true" />
            {isBn ? 'দীর্ঘমেয়াদী AI মেমোরি' : 'Long-Term AI Memory'}
          </h1>
          <p className="text-sm text-[#94A3B8]">
            {isBn
              ? 'আপনার পছন্দ, নির্দেশনা, নোট ও প্রজেক্ট এখানেই স্থানীয়ভাবে সংরক্ষিত থাকে এবং অন্য কোনো অ্যাকাউন্টে কখনো শেয়ার হয় না।'
              : 'Persistent preferences, instructions, notes, and projects stored locally on your device.'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enableInjection}
          onClick={() => onToggleInjection(!enableInjection)}
          className={`min-h-[42px] rounded-xl border px-4 text-xs font-semibold transition-colors ${
            enableInjection
              ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399]'
              : 'border-[#1E2D45] bg-[#0F1623] text-[#94A3B8]'
          }`}
        >
          {enableInjection
            ? isBn
              ? 'AI চ্যাটে মেমোরি চালু'
              : 'Memory Context: ON'
            : isBn
              ? 'AI চ্যাটে মেমোরি বন্ধ'
              : 'Memory Context: OFF'}
        </button>
      </header>

      {/* Add Memory Form */}
      <section className="space-y-3 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5">
        <h2 className="text-sm font-semibold text-[#F8FAFC]">
          {isBn ? 'নতুন মেমোরি যোগ করুন' : 'Save a new memory'}
        </h2>
        <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
            aria-label={isBn ? 'মেমোরির ধরন' : 'Memory category'}
            className="min-h-[44px] rounded-xl border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {isBn ? c.bn : c.en}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newTags}
            onChange={(e) => setNewTags(e.target.value)}
            placeholder={isBn ? 'ট্যাগ (কমা দিয়ে, যেমন: android, work)' : 'Tags (comma-separated, e.g. android, work)'}
            className="min-h-[44px] rounded-xl border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
          />
        </div>
        <textarea
          rows={2}
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          placeholder={
            isBn
              ? 'যেমন: আমি সবসময় সহজ বাংলায় ধাপে ধাপে ব্যাখ্যা পছন্দ করি...'
              : 'e.g. Always explain Android Gradle issues step by step...'
          }
          className="w-full resize-none rounded-xl border border-[#1E2D45] bg-[#070B12] px-3.5 py-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
        />
        {errorMsg && <p className="text-xs text-[#FCA5A5]">{errorMsg}</p>}
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399]"
        >
          <Plus className="h-4 w-4" />
          {isBn ? 'মেমোরিতে রাখুন' : 'Save memory'}
        </button>
      </section>

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isBn ? 'মেমোরি খুঁজুন...' : 'Search memories...'}
            className="min-h-[42px] w-full rounded-xl border border-[#1E2D45] bg-[#0F1623] pl-9 pr-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
          />
        </div>
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value as MemoryCategory | 'all')}
          aria-label={isBn ? 'ক্যাটাগরি ফিল্টার' : 'Filter category'}
          className="min-h-[42px] rounded-xl border border-[#1E2D45] bg-[#0F1623] px-3 text-sm text-[#F8FAFC]"
        >
          <option value="all">{isBn ? 'সব ধরন' : 'All categories'}</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {isBn ? c.bn : c.en}
            </option>
          ))}
        </select>

        {memories.length > 0 &&
          (confirmClear ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onSaveMemories([]);
                  setConfirmClear(false);
                }}
                className="min-h-[40px] rounded-lg bg-[#DC2626] px-3.5 text-xs font-semibold text-white"
              >
                {isBn ? 'সব মুছুন' : 'Confirm clear'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] rounded-lg border border-[#1E2D45] px-3 text-xs text-[#CBD5E1]"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[40px] rounded-lg border border-[#DC2626]/40 px-3.5 text-xs font-semibold text-[#F87171] hover:bg-[#DC2626]/10"
            >
              {isBn ? 'সব মুছে ফেলুন' : 'Clear all'}
            </button>
          ))}
      </div>

      {/* Memory List */}
      <section className="space-y-2.5">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-8 text-center text-sm text-[#94A3B8]">
            {isBn ? 'এখনো কোনো মেমোরি সংরক্ষিত নেই।' : 'No saved memories match your filter.'}
          </div>
        ) : (
          filtered.map((mem) => (
            <div
              key={mem.id}
              className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs font-semibold text-[#34D399]">
                  {catLabel(mem.category)}
                </span>
                <div className="flex items-center gap-1">
                  {editingId === mem.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(mem.id)}
                        aria-label={isBn ? 'সংরক্ষণ' : 'Save'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#34D399] hover:bg-[#10B981]/15"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label={isBn ? 'বাতিল' : 'Cancel'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#151F30]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(mem.id);
                          setEditDraft(mem.content);
                        }}
                        aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#151F30] hover:text-white"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveMemories(memories.filter((x) => x.id !== mem.id))}
                        aria-label={isBn ? 'মুছুন' : 'Delete'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#F43F5E]/15 hover:text-[#F87171]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {editingId === mem.id ? (
                <textarea
                  rows={2}
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  className="w-full rounded-lg border border-[#10B981] bg-[#070B12] px-3 py-2 text-sm text-[#F8FAFC]"
                />
              ) : (
                <p className="text-sm leading-relaxed text-[#E2E8F0]">{mem.content}</p>
              )}

              {mem.tags.length > 0 && (
                <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[#94A3B8]">
                  {mem.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </section>
    </div>
  );
}
