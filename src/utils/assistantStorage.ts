import type { Conversation, MemoryItem, ReminderItem } from '../types';

const KEYS = {
  conversations: 'poran_ai_conversations_v1',
  activeConversationId: 'poran_ai_active_conv_v1',
  memories: 'poran_ai_memories_v1',
  reminders: 'poran_ai_reminders_v1',
} as const;

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadConversations(): Conversation[] {
  return safeRead<Conversation[]>(KEYS.conversations, []);
}

export function saveConversations(items: Conversation[]): boolean {
  return safeWrite(KEYS.conversations, items.slice(0, 60));
}

export function loadActiveConversationId(): string | null {
  return safeRead<string | null>(KEYS.activeConversationId, null);
}

export function saveActiveConversationId(id: string | null): boolean {
  return safeWrite(KEYS.activeConversationId, id);
}

export function loadMemories(): MemoryItem[] {
  return safeRead<MemoryItem[]>(KEYS.memories, []);
}

export function saveMemories(items: MemoryItem[]): boolean {
  return safeWrite(KEYS.memories, items.slice(0, 200));
}

export function loadReminders(): ReminderItem[] {
  return safeRead<ReminderItem[]>(KEYS.reminders, []);
}

export function saveReminders(items: ReminderItem[]): boolean {
  return safeWrite(KEYS.reminders, items.slice(0, 100));
}

export function wipeAssistantStorage(): void {
  if (typeof window === 'undefined') return;
  Object.values(KEYS).forEach((key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  });
}
