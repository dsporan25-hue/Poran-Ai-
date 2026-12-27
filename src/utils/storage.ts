import type {
  BlacklistEntry,
  LocalContact,
  PrivacyVaultSettings,
  SearchHistoryItem,
  WhatsAppObservation,
} from '../types';
import { normalizePhoneNumber } from './phone';

const STORAGE_KEYS = {
  contacts: 'poran_ai_contacts_v1',
  blacklist: 'poran_ai_blacklist_v1',
  history: 'poran_ai_history_v1',
  whatsappNotes: 'poran_ai_whatsapp_obs_v1',
  settings: 'poran_ai_settings_v1',
} as const;

export const DEFAULT_SETTINGS: PrivacyVaultSettings = {
  language: 'bn',
  encryptBackupByDefault: true,
  repeatCallerAlertThreshold: 2,
  autoSaveHistory: true,
  vaultPinHash: null,
  defaultModel: 'gemini-helium',
  defaultRole: 'assistant',
  femaleVoice: 'Kore',
  voiceSpeed: 1,
  enableWebSearchByDefault: false,
  enableMemoryInjection: true,
  autoSpeakReplies: false,
  preferredSpeechLang: 'bn',
};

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

export function loadContacts(): LocalContact[] {
  return safeRead<LocalContact[]>(STORAGE_KEYS.contacts, []);
}

export function saveContacts(contacts: LocalContact[]): boolean {
  return safeWrite(STORAGE_KEYS.contacts, contacts);
}

export function loadBlacklist(): BlacklistEntry[] {
  return safeRead<BlacklistEntry[]>(STORAGE_KEYS.blacklist, []);
}

export function saveBlacklist(entries: BlacklistEntry[]): boolean {
  return safeWrite(STORAGE_KEYS.blacklist, entries);
}

export function loadHistory(): SearchHistoryItem[] {
  return safeRead<SearchHistoryItem[]>(STORAGE_KEYS.history, []);
}

export function saveHistory(items: SearchHistoryItem[]): boolean {
  return safeWrite(STORAGE_KEYS.history, items.slice(0, 200));
}

export function loadWhatsAppObservations(): WhatsAppObservation[] {
  return safeRead<WhatsAppObservation[]>(STORAGE_KEYS.whatsappNotes, []);
}

export function saveWhatsAppObservations(items: WhatsAppObservation[]): boolean {
  return safeWrite(STORAGE_KEYS.whatsappNotes, items);
}

export function loadSettings(): PrivacyVaultSettings {
  const stored = safeRead<Partial<PrivacyVaultSettings>>(STORAGE_KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...stored };
}

export function saveSettings(settings: PrivacyVaultSettings): boolean {
  return safeWrite(STORAGE_KEYS.settings, settings);
}

export function wipeAllLocalData(): void {
  if (typeof window === 'undefined') return;
  Object.values(STORAGE_KEYS).forEach((key) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage errors during wipe
    }
  });
}

export function parseVCardContacts(text: string): LocalContact[] {
  const blocks = text.split(/END:VCARD/i);
  const results: LocalContact[] = [];
  const now = new Date().toISOString();

  for (const block of blocks) {
    const fnMatch = block.match(/^FN[^:]*:(.+)$/im);
    const telMatches = Array.from(block.matchAll(/^TEL[^:]*:(.+)$/gim));
    if (!fnMatch || telMatches.length === 0) continue;
    const name = fnMatch[1].trim();
    for (const telMatch of telMatches) {
      const rawPhone = telMatch[1].trim();
      const normalized = normalizePhoneNumber(rawPhone);
      if (!normalized.valid) continue;
      results.push({
        id: `cnt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name,
        rawPhone,
        e164: normalized.e164,
        createdAt: now,
      });
    }
  }
  return results;
}

export function parseCsvContacts(text: string): LocalContact[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results: LocalContact[] = [];
  const now = new Date().toISOString();

  for (const line of lines) {
    // Skip header row if obvious
    if (/^(name|full\s*name|নাম)\s*,/i.test(line)) continue;
    const parts = line.split(',').map((p) => p.replace(/^"|"$/g, '').trim());
    if (parts.length < 2) continue;
    const [name, rawPhone, note] = parts;
    if (!name || !rawPhone) continue;
    const normalized = normalizePhoneNumber(rawPhone);
    if (!normalized.valid) continue;
    results.push({
      id: `cnt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name,
      rawPhone,
      e164: normalized.e164,
      note: note || undefined,
      createdAt: now,
    });
  }
  return results;
}

export async function sha256Hex(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function encryptJsonWithPassphrase(
  data: unknown,
  passphrase: string
): Promise<string> {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const plaintext = encoder.encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);
  return JSON.stringify({
    format: 'PORAN-AI-VAULT-v1',
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-120000',
    salt: arrayBufferToBase64(salt.buffer),
    iv: arrayBufferToBase64(iv.buffer),
    data: arrayBufferToBase64(ciphertext),
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
