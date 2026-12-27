export type AppLanguage = 'bn' | 'en';

export type NavView =
  | 'assistant'
  | 'voice'
  | 'tools'
  | 'history'
  | 'settings'
  | 'studio'
  | 'memory'
  | 'coding'
  | 'reminders'
  | 'android-control'
  | 'phone-search'
  | 'whatsapp'
  | 'imo'
  | 'facebook'
  | 'scam'
  | 'caller'
  | 'blacklist';

export type AssistantRole = 'friend' | 'assistant' | 'intelligent';

export type AIModelId =
  | 'gemini-helium'
  | 'gemini-4-hydrogen'
  | 'gemini-3.5-flash-lite';

export type FemaleVoiceId = 'Kore' | 'Zephyr';

export type SupportedChatLanguage = 'bn' | 'en' | 'hi' | 'auto';

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface FileAttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'pdf' | 'text';
  previewDataUrl?: string;
}

export interface PreparedAttachment extends FileAttachmentMeta {
  dataBase64?: string;
  extractedText?: string;
}

export type RiskLevel =
  | 'LOW RISK'
  | 'MEDIUM RISK'
  | 'HIGH RISK'
  | 'INSUFFICIENT INFORMATION';

export interface LocalContact {
  id: string;
  name: string;
  rawPhone: string;
  e164: string;
  note?: string;
  createdAt: string;
}

export interface BlacklistEntry {
  id: string;
  e164: string;
  displayPhone: string;
  label: string;
  reason: string;
  category: 'scam' | 'spam' | 'harassment' | 'fake-id' | 'other';
  reportCount: number;
  createdAt: string;
  updatedAt: string;
}

export type HistoryKind =
  | 'phone'
  | 'whatsapp'
  | 'imo'
  | 'facebook'
  | 'scam'
  | 'caller';

export interface SearchHistoryItem {
  id: string;
  kind: HistoryKind;
  query: string;
  summary: string;
  riskLevel?: RiskLevel;
  operator?: string;
  matchedContactName?: string;
  isBlacklisted?: boolean;
  createdAt: string;
}

export interface PhoneAnalysis {
  valid: boolean;
  rawInput: string;
  digitsOnly: string;
  e164: string;
  waDigits: string;
  displayFormatted: string;
  countryCode: string;
  countryName: string;
  isBangladesh: boolean;
  operator: string;
  whatsappUrl: string;
  imoDeepLink: string;
  telUrl: string;
  errorKey?: 'empty' | 'too_short' | 'too_long' | 'invalid_chars';
}

export interface LocalPatternSignal {
  id: string;
  category: 'mfs' | 'otp' | 'urgency' | 'link' | 'impersonation' | 'prize';
  severity: 'medium' | 'high';
  titleBn: string;
  titleEn: string;
  matchedTerms: string[];
}

export interface RiskReport {
  riskLevel: RiskLevel;
  summary: string;
  reasons: string[];
  evidence: string[];
  recommendedActions: string[];
  limitations?: string;
  source: 'gemini' | 'local-only';
  analyzedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  error?: boolean;
  sources?: SourceCitation[];
  attachments?: FileAttachmentMeta[];
  model?: AIModelId;
  assistantRole?: AssistantRole;
  usedSearch?: boolean;
  searchUnavailableNote?: string;
}

export interface Conversation {
  id: string;
  title: string;
  category: 'general' | 'coding' | 'study' | 'writing' | 'security';
  role: AssistantRole;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export type MemoryCategory =
  | 'preference'
  | 'instruction'
  | 'fact'
  | 'note'
  | 'project';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  dueAt: string;
  notes?: string;
  completed: boolean;
  createdAt: string;
}

export type PermissionKey =
  | 'notifications'
  | 'camera'
  | 'microphone'
  | 'contacts'
  | 'clipboard'
  | 'internet'
  | 'call_screening'
  | 'call_log'
  | 'phone_state';

export type PermissionStatusState =
  | 'granted'
  | 'denied'
  | 'prompt'
  | 'unsupported'
  | 'android_only';

export interface PermissionDefinition {
  key: PermissionKey;
  titleBn: string;
  titleEn: string;
  reasonBn: string;
  reasonEn: string;
  fallbackBn: string;
  fallbackEn: string;
  featureBn: string;
  featureEn: string;
  platform: 'web' | 'android_only';
}

export interface WhatsAppObservation {
  e164: string;
  status: 'unknown' | 'confirmed_found' | 'confirmed_not_found';
  note: string;
  updatedAt: string;
}

export interface PrivacyVaultSettings {
  language: AppLanguage;
  encryptBackupByDefault: boolean;
  repeatCallerAlertThreshold: number;
  autoSaveHistory: boolean;
  vaultPinHash: string | null;
  defaultModel?: AIModelId;
  defaultRole?: AssistantRole;
  femaleVoice?: FemaleVoiceId;
  voiceSpeed?: number;
  enableWebSearchByDefault?: boolean;
  enableMemoryInjection?: boolean;
  autoSpeakReplies?: boolean;
  preferredSpeechLang?: SupportedChatLanguage;
}
