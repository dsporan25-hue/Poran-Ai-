import { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  Conversation,
  SearchHistoryItem,
} from '../../types';
import { HistoryView } from './HistoryView';

interface ConversationsHistoryViewProps {
  language: AppLanguage;
  conversations: Conversation[];
  activeConversationId: string | null;
  searchHistory: SearchHistoryItem[];
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onDeleteSearchItem: (id: string) => void;
  onClearSearchHistory: () => void;
}

export function ConversationsHistoryView({
  language,
  conversations,
  activeConversationId,
  searchHistory,
  onSelectConversation,
  onNewConversation,
  onRenameConversation,
  onDeleteConversation,
  onDeleteSearchItem,
  onClearSearchHistory,
}: ConversationsHistoryViewProps) {
  const isBn = language === 'bn';
  const [tab, setTab] = useState<'chats' | 'security'>('chats');
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.messages.some((m) => m.text.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [conversations, query]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            {isBn ? 'হিস্ট্রি ও কথোপকথন' : 'History & Conversations'}
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {isBn
              ? 'আগের AI চ্যাট চালিয়ে যান, নাম পরিবর্তন করুন অথবা নিরাপত্তা সার্চ হিস্ট্রি দেখুন।'
              : 'Resume past AI conversations, rename or search them, or inspect security lookups.'}
          </p>
        </div>
        <div className="flex rounded-xl border border-[#1E2D45] bg-[#0F1623] p-1">
          <button
            type="button"
            onClick={() => setTab('chats')}
            className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors ${
              tab === 'chats' ? 'bg-[#10B981] text-[#042F2E]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {isBn ? `AI চ্যাট (${conversations.length})` : `AI Chats (${conversations.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('security')}
            className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors ${
              tab === 'security' ? 'bg-[#10B981] text-[#042F2E]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {isBn ? `নিরাপত্তা (${searchHistory.length})` : `Lookups (${searchHistory.length})`}
          </button>
        </div>
      </header>

      {tab === 'chats' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isBn ? 'কথোপকথন খুঁজুন...' : 'Search conversations...'}
                className="min-h-[42px] w-full rounded-xl border border-[#1E2D45] bg-[#0F1623] pl-9 pr-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
              />
            </div>
            <button
              type="button"
              onClick={onNewConversation}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#10B981] px-4 text-xs font-semibold text-[#042F2E] hover:bg-[#34D399]"
            >
              <Plus className="h-4 w-4" />
              {isBn ? 'নতুন চ্যাট' : 'New chat'}
            </button>
          </div>

          {filteredChats.length === 0 ? (
            <div className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-8 text-center text-sm text-[#94A3B8]">
              {isBn ? 'কোনো সংরক্ষিত AI চ্যাট পাওয়া যায়নি।' : 'No saved AI conversations yet.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredChats.map((conv) => (
                <div
                  key={conv.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                    conv.id === activeConversationId
                      ? 'border-[#10B981]/50 bg-[#10B981]/10'
                      : 'border-[#1E2D45] bg-[#0F1623] hover:border-[#2F4361]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {editingId === conv.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          className="min-h-[36px] flex-1 rounded-lg border border-[#10B981] bg-[#070B12] px-2.5 text-sm text-[#F8FAFC]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (draftTitle.trim()) onRenameConversation(conv.id, draftTitle.trim());
                            setEditingId(null);
                          }}
                          className="text-[#34D399]"
                          aria-label={isBn ? 'সংরক্ষণ' : 'Save title'}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-[#94A3B8]"
                          aria-label={isBn ? 'বাতিল' : 'Cancel'}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conv.id)}
                        className="flex w-full items-start gap-3 text-left"
                      >
                        <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#F8FAFC]">
                            {conv.title}
                          </p>
                          <p className="mt-0.5 text-xs text-[#94A3B8]">
                            {conv.messages.length} {isBn ? 'টি বার্তা' : 'messages'} ·{' '}
                            {new Date(conv.updatedAt).toLocaleDateString(isBn ? 'bn-BD' : 'en-US')}
                          </p>
                        </div>
                      </button>
                    )}
                  </div>

                  {editingId !== conv.id && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(conv.id);
                          setDraftTitle(conv.title);
                        }}
                        aria-label={isBn ? 'নাম পরিবর্তন' : 'Rename'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#151F30] hover:text-white"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteConversation(conv.id)}
                        aria-label={isBn ? 'মুছুন' : 'Delete'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#F43F5E]/15 hover:text-[#F87171]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <HistoryView
          language={language}
          items={searchHistory}
          onDeleteItem={onDeleteSearchItem}
          onClearAll={onClearSearchHistory}
        />
      )}
    </div>
  );
}
