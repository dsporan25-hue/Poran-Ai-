import { useState } from 'react';
import { Bell, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import type { AppLanguage, PermissionKey, ReminderItem } from '../../types';
import { createId } from '../../utils/storage';

interface RemindersViewProps {
  language: AppLanguage;
  reminders: ReminderItem[];
  onSaveReminders: (next: ReminderItem[]) => void;
  onRequestPermission: (key: PermissionKey) => void;
}

export function RemindersView({
  language,
  reminders,
  onSaveReminders,
  onRequestPermission,
}: RemindersViewProps) {
  const isBn = language === 'bn';
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [notes, setNotes] = useState('');

  const handleAdd = () => {
    if (!title.trim()) return;
    const item: ReminderItem = {
      id: createId('rem'),
      title: title.trim(),
      dueAt: dueAt || new Date(Date.now() + 3600_000).toISOString().slice(0, 16),
      notes: notes.trim() || undefined,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    onSaveReminders([item, ...reminders]);
    setTitle('');
    setDueAt('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-[#F8FAFC]">
            <Bell className="h-6 w-6 text-[#10B981]" />
            {isBn ? 'রিমাইন্ডার ম্যানেজার' : 'Reminder Manager'}
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {isBn
              ? 'আপনার দৈনন্দিন কাজ ও সময়সূচি স্থানীয়ভাবে সংরক্ষণ করুন।'
              : 'Save daily tasks and scheduled reminders locally on your device.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRequestPermission('notifications')}
          className="min-h-[40px] rounded-xl border border-[#1E2D45] bg-[#0F1623] px-3.5 text-xs font-medium text-[#E2E8F0] hover:border-[#2F4361]"
        >
          {isBn ? 'নোটিফিকেশন অনুমতি' : 'Notification permission'}
        </button>
      </header>

      <section className="space-y-3 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isBn ? 'কী মনে রাখতে চান?' : 'What should I remind you about?'}
            className="min-h-[44px] rounded-xl border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
          />
          <input
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            aria-label={isBn ? 'তারিখ ও সময়' : 'Due date and time'}
            className="min-h-[44px] rounded-xl border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
          />
        </div>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={isBn ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Optional note'}
          className="min-h-[42px] w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#64748B]"
        />
        <button
          type="button"
          disabled={!title.trim()}
          onClick={handleAdd}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {isBn ? 'রিমাইন্ডার যোগ করুন' : 'Add reminder'}
        </button>
      </section>

      <section className="space-y-2.5">
        {reminders.length === 0 ? (
          <div className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-8 text-center text-sm text-[#94A3B8]">
            {isBn ? 'এখনো কোনো রিমাইন্ডার নেই।' : 'No reminders saved yet.'}
          </div>
        ) : (
          reminders.map((rem) => (
            <div
              key={rem.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-4"
            >
              <button
                type="button"
                onClick={() =>
                  onSaveReminders(
                    reminders.map((r) =>
                      r.id === rem.id ? { ...r, completed: !r.completed } : r
                    )
                  )
                }
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                {rem.completed ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#34D399]" />
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 shrink-0 text-[#64748B]" />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium ${
                      rem.completed ? 'line-through text-[#64748B]' : 'text-[#F8FAFC]'
                    }`}
                  >
                    {rem.title}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-[#94A3B8]">
                    {rem.dueAt.replace('T', ' ')}
                  </p>
                  {rem.notes && <p className="mt-0.5 text-xs text-[#CBD5E1]">{rem.notes}</p>}
                </div>
              </button>
              <button
                type="button"
                onClick={() => onSaveReminders(reminders.filter((r) => r.id !== rem.id))}
                aria-label={isBn ? 'মুছুন' : 'Delete reminder'}
                className="text-[#94A3B8] hover:text-[#F87171]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
