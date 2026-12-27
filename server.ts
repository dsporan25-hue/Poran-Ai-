import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_MODEL = 'gemini-helium';
const ALLOWED_MODELS = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);
const ALLOWED_VOICES = new Set(['Kore', 'Zephyr']);

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
]);

const RISK_REPORT_SCHEMA = {
  type: 'object',
  properties: {
    riskLevel: {
      type: 'string',
      enum: ['LOW RISK', 'MEDIUM RISK', 'HIGH RISK', 'INSUFFICIENT INFORMATION'],
      description: 'Final calibrated risk assessment category.',
    },
    summary: {
      type: 'string',
      description: 'Short, plain-language summary in the requested language.',
    },
    reasons: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concrete factual reasons behind the assigned risk level.',
    },
    evidence: {
      type: 'array',
      items: { type: 'string' },
      description: 'Exact phrases, visible indicators, or URLs extracted strictly from the user input.',
    },
    recommendedActions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Practical, safe next steps for the user.',
    },
    limitations: {
      type: 'string',
      description: 'Explicit statement of what cannot be confirmed from the provided input.',
    },
  },
  required: ['riskLevel', 'summary', 'reasons', 'evidence', 'recommendedActions', 'limitations'],
};

function getApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return apiKey;
}

// Module-scope reusable Gemini clients
let cachedKey: string | null = null;
let sharedAi: GoogleGenAI | null = null;
let sharedAudioAi: GoogleGenAI | null = null;
let sharedLiveAi: GoogleGenAI | null = null;

function ensureClients(): {
  ai: GoogleGenAI;
  audioAi: GoogleGenAI;
  liveAi: GoogleGenAI;
} | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  if (cachedKey !== apiKey || !sharedAi || !sharedAudioAi || !sharedLiveAi) {
    cachedKey = apiKey;
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    // TTS & audio transcription require v1beta
    sharedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    // Live API (BidiGenerateContent) requires v1beta
    sharedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return { ai: sharedAi, audioAi: sharedAudioAi, liveAi: sharedLiveAi };
}

function resolveModel(raw: unknown): string {
  if (typeof raw === 'string' && ALLOWED_MODELS.has(raw.trim())) {
    return raw.trim();
  }
  return DEFAULT_MODEL;
}

function resolveVoice(raw: unknown): string {
  if (typeof raw === 'string' && ALLOWED_VOICES.has(raw.trim())) {
    return raw.trim();
  }
  return 'Kore';
}

function normalizeImageUpload(
  raw: unknown
): { mimeType: 'image/png' | 'image/jpeg' | 'image/webp'; data: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { mimeType?: unknown; data?: unknown };
  if (typeof candidate.mimeType !== 'string' || typeof candidate.data !== 'string') {
    return null;
  }
  const mimeType = candidate.mimeType.trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return null;
  }
  const base64Clean = candidate.data.includes(',')
    ? candidate.data.split(',')[1] ?? ''
    : candidate.data;
  if (!base64Clean || base64Clean.length > 10_500_000) {
    return null;
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64Clean)) {
    return null;
  }
  return {
    mimeType: mimeType as 'image/png' | 'image/jpeg' | 'image/webp',
    data: base64Clean.replace(/\s/g, ''),
  };
}

type PromptContentPart =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: 'image/png' | 'image/jpeg' | 'image/webp'; data: string }
  | { type: 'document'; mime_type: 'application/pdf'; data: string };

function normalizeChatAttachments(raw: unknown): PromptContentPart[] {
  if (!Array.isArray(raw)) return [];
  const parts: PromptContentPart[] = [];
  for (const item of raw.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue;
    const att = item as {
      name?: unknown;
      kind?: unknown;
      mimeType?: unknown;
      dataBase64?: unknown;
      extractedText?: unknown;
    };
    const fileName = typeof att.name === 'string' ? att.name.trim().slice(0, 120) : 'attachment';
    if (att.kind === 'image' && typeof att.dataBase64 === 'string') {
      const img = normalizeImageUpload({ mimeType: att.mimeType, data: att.dataBase64 });
      if (img) {
        parts.push({ type: 'text', text: `[Attached Image: ${fileName}]` });
        parts.push({ type: 'image', mime_type: img.mimeType, data: img.data });
      }
    } else if (att.kind === 'pdf' && typeof att.dataBase64 === 'string') {
      const base64Clean = att.dataBase64.includes(',')
        ? att.dataBase64.split(',')[1] ?? ''
        : att.dataBase64;
      if (base64Clean && base64Clean.length <= 10_500_000 && /^[A-Za-z0-9+/=\s]+$/.test(base64Clean)) {
        parts.push({ type: 'text', text: `[Attached PDF Document: ${fileName}]` });
        parts.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: base64Clean.replace(/\s/g, ''),
        });
      }
    } else if (att.kind === 'text' && typeof att.extractedText === 'string' && att.extractedText.trim()) {
      parts.push({
        type: 'text',
        text: `[Attached Document Content: ${fileName}]\n"""\n${att.extractedText.trim().slice(0, 28_000)}\n"""`,
      });
    }
  }
  return parts;
}

function extractCitations(interaction: { steps?: Array<Record<string, unknown>> }): Array<{ url: string; title?: string }> {
  const byUrl = new Map<string, { url: string; title?: string }>();
  for (const step of interaction.steps ?? []) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> }>) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && typeof ann.url === 'string' && /^https?:\/\//i.test(ann.url)) {
              if (!byUrl.has(ann.url)) {
                byUrl.set(ann.url, { url: ann.url, title: typeof ann.title === 'string' ? ann.title : undefined });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(byUrl.values()).slice(0, 8);
}

function extractErrorMessage(err: unknown, lang: 'bn' | 'en'): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message:
        lang === 'bn'
          ? 'AI সার্ভিসের API Key সঠিক নয় বা অনুমতি নেই। Settings > Secrets প্যানেল যাচাই করুন।'
          : 'The AI API key is invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message:
        lang === 'bn'
          ? 'AI সার্ভিসের ব্যবহারের সীমা সাময়িকভাবে পূর্ণ হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।'
          : 'AI service rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    message:
      lang === 'bn'
        ? 'AI বিশ্লেষণ সম্পন্ন করা যায়নি। ইন্টারনেট সংযোগ বা কিছুক্ষণ পরে আবার চেষ্টা করুন।'
        : 'Unable to complete AI request right now. Please retry shortly.',
  };
}

function safeParseRiskReport(rawText: string | undefined, fallbackLang: 'bn' | 'en') {
  if (!rawText) throw new Error('Empty AI response');
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '');
  const parsed = JSON.parse(cleaned) as {
    riskLevel?: string;
    summary?: string;
    reasons?: unknown;
    evidence?: unknown;
    recommendedActions?: unknown;
    limitations?: string;
  };
  const validLevels = new Set([
    'LOW RISK',
    'MEDIUM RISK',
    'HIGH RISK',
    'INSUFFICIENT INFORMATION',
  ]);
  const riskLevel =
    typeof parsed.riskLevel === 'string' && validLevels.has(parsed.riskLevel)
      ? parsed.riskLevel
      : 'INSUFFICIENT INFORMATION';
  const toStringArray = (val: unknown): string[] =>
    Array.isArray(val)
      ? val.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 8)
      : [];

  return {
    riskLevel,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : fallbackLang === 'bn'
          ? 'পর্যাপ্ত তথ্য পাওয়া যায়নি।'
          : 'Insufficient information to determine risk.',
    reasons: toStringArray(parsed.reasons),
    evidence: toStringArray(parsed.evidence),
    recommendedActions: toStringArray(parsed.recommendedActions),
    limitations: typeof parsed.limitations === 'string' ? parsed.limitations.trim() : '',
    source: 'gemini' as const,
    analyzedAt: new Date().toISOString(),
  };
}

function buildMissingKeyResponse(lang: 'bn' | 'en') {
  return {
    error:
      lang === 'bn'
        ? 'সার্ভারে GEMINI_API_KEY সেট করা নেই। Settings > Secrets প্যানেলে API Key কনফিগার করলে AI চালু হবে।'
        : 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable AI features.',
    code: 'AI_KEY_MISSING',
  };
}

function buildAssistantSystemPrompt(params: {
  lang: 'bn' | 'en';
  role: string;
  memoriesText: string;
  voiceMode?: boolean;
}) {
  const roleDesc =
    params.role === 'friend'
      ? 'Adopt the persona of a warm, respectful, intelligent AI Friend: natural conversational warmth, light appropriate humor, empathetic listening, and practical support.'
      : params.role === 'intelligent'
        ? 'Adopt the persona of an Intelligent Analyst & Problem Solver: structured step-by-step reasoning, clear explanations of complex concepts, balanced trade-offs, and concise clarity.'
        : 'Adopt the persona of a calm, dependable Personal Assistant: action-oriented guidance, planning, reminders, productivity, daily task help, and personal digital safety.';

  const languageRule =
    params.lang === 'bn'
      ? 'Respond primarily in natural, friendly, respectful Bangla (বাংলা), unless the user writes in another language (such as English or Hindi) — in which case reply in the user’s language seamlessly. Keep technical terms like OTP, Android, Gradle, WhatsApp, IMO, bKash, Nagad readable.'
      : 'Reply in the same language the user uses (default English; fluent in Bangla, Hindi, and other major languages).';

  const voiceRule = params.voiceMode
    ? '\n- VOICE OUTPUT MODE: Keep replies natural, warm, concise, and easy to speak aloud (avoid heavy markdown tables, raw URLs, or excessive symbol clutter).'
    : '';

  const memorySection = params.memoriesText
    ? `\n\nUser-Saved Personal Memories (respect these silently without awkwardly reciting them):\n${params.memoriesText}`
    : '';

  return `You are PORAN AI (developer: PORAN STUDIO), a real, multifunctional Personal AI Assistant with a friendly female persona.
${roleDesc}
${languageRule}

Core Honesty & Safety Rules:
- Never pretend you performed a real-world phone action (SMS, call, Wi-Fi toggle, file deletion, alarm, GitHub push) unless the user executes it through a real approved button/intent.
- Never fabricate web search results, citations, hidden phone owner records, WhatsApp/IMO account status, or Facebook private database access.
- When asked about current/live facts without search results, explicitly note your knowledge limitation.
- Help generously with coding (HTML/CSS/JS/TS/Python/Java/Kotlin/Gradle/GitHub Actions), study, writing, translation, math, documents, OCR from images, and personal anti-scam security (bKash/Nagad OTP safety, phishing links).
- Do not sound robotic.${voiceRule}${memorySection}`;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    const clients = ensureClients();
    res.json({
      ok: true,
      aiConfigured: Boolean(clients),
      liveVoiceConfigured: Boolean(clients),
      ttsConfigured: Boolean(clients),
      models: Array.from(ALLOWED_MODELS),
      defaultModel: DEFAULT_MODEL,
      version: '2.0.0',
    });
  });

  app.post('/api/ai/chat', async (req, res) => {
    const lang: 'bn' | 'en' = req.body?.language === 'en' ? 'en' : 'bn';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const model = resolveModel(req.body?.model);
    const role = typeof req.body?.assistantRole === 'string' ? req.body.assistantRole : 'assistant';
    const useWebSearch = Boolean(req.body?.useWebSearch);
    const voiceMode = Boolean(req.body?.voiceMode);
    const memoriesText =
      typeof req.body?.memoriesText === 'string' ? req.body.memoriesText.trim().slice(0, 3000) : '';
    const attachmentParts = normalizeChatAttachments(req.body?.attachments);

    if ((!message && attachmentParts.length === 0) || message.length > 8000) {
      res.status(400).json({
        error:
          lang === 'bn'
            ? 'অনুগ্রহ করে একটি বৈধ প্রশ্ন লিখুন বা ফাইল যুক্ত করুন (সর্বোচ্চ ৮০০০ অক্ষর)।'
            : 'Please enter a valid message or attach a supported file (max 8,000 characters).',
      });
      return;
    }

    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }

    const sanitizedHistory = rawHistory
      .filter(
        (item: unknown): item is { role: 'user' | 'assistant'; text: string } =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'assistant') &&
          typeof (item as { text?: unknown }).text === 'string' &&
          (item as { text: string }).text.trim().length > 0
      )
      .slice(-14);

    const systemInstruction = buildAssistantSystemPrompt({
      lang,
      role,
      memoriesText,
      voiceMode,
    });

    const transcriptContext =
      sanitizedHistory.length > 0
        ? sanitizedHistory
            .map(
              (t: { role: 'user' | 'assistant'; text: string }) =>
                `${t.role === 'user' ? 'User' : 'PORAN AI'}: ${t.text.slice(0, 1200)}`
            )
            .join('\n')
        : '';

    const promptText = transcriptContext
      ? `Previous conversation context:\n${transcriptContext}\n\nLatest User Message:\n${message || 'Please inspect and summarize the attached file(s).'}`
      : message || 'Please inspect and summarize the attached file(s).';

    const inputPayload: string | PromptContentPart[] =
      attachmentParts.length > 0
        ? [...attachmentParts, { type: 'text', text: promptText }]
        : promptText;

    let sources: Array<{ url: string; title?: string }> = [];
    let usedSearch = false;
    let searchUnavailableNote: string | undefined;

    try {
      const interaction = await clients.ai.interactions.create({
        model,
        input: inputPayload,
        system_instruction: systemInstruction,
        store: false,
        ...(useWebSearch ? { tools: [{ type: 'google_search' }] } : {}),
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error:
            lang === 'bn'
              ? 'AI থেকে উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।'
              : 'No response text returned from AI. Please try again.',
        });
        return;
      }

      if (useWebSearch) {
        sources = extractCitations(interaction as unknown as { steps?: Array<Record<string, unknown>> });
        usedSearch = true;
      }

      res.json({ reply, model, sources, usedSearch, searchUnavailableNote });
    } catch (err) {
      // If web search tool failed for model/quota reason, retry once without search and disclose honestly
      if (useWebSearch) {
        try {
          const fallback = await clients.ai.interactions.create({
            model,
            input: inputPayload,
            system_instruction: systemInstruction,
            store: false,
          });
          const reply = fallback.output_text?.trim();
          if (reply) {
            searchUnavailableNote =
              lang === 'bn'
                ? 'এই মুহূর্তে লাইভ ওয়েবে সার্চ করা যায়নি — নিচের উত্তরটি মডেলের নিজস্ব জ্ঞান থেকে দেওয়া হয়েছে।'
                : 'Live web search was unavailable for this request — answered from model knowledge.';
            res.json({ reply, model, sources: [], usedSearch: false, searchUnavailableNote });
            return;
          }
        } catch {
          // Fall through to mapped error
        }
      }
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/tool', async (req, res) => {
    const lang: 'bn' | 'en' = req.body?.language === 'en' ? 'en' : 'bn';
    const tool = typeof req.body?.tool === 'string' ? req.body.tool.trim() : 'general';
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const extra = typeof req.body?.extra === 'string' ? req.body.extra.trim().slice(0, 200) : '';
    const model = resolveModel(req.body?.model);
    const attachmentParts = normalizeChatAttachments(req.body?.attachments);

    if ((!prompt && attachmentParts.length === 0) || prompt.length > 10000) {
      res.status(400).json({
        error:
          lang === 'bn'
            ? 'অনুগ্রহ করে ইনপুট লিখুন বা সমর্থিত ফাইল আপলোড করুন।'
            : 'Please provide input text or attach a supported file.',
      });
      return;
    }

    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }

    const toolInstructions: Record<string, string> = {
      'web-search':
        'You are PORAN AI Web Research Engine. Search Google for up-to-date information, synthesize accurately, separate verified facts from uncertainty, and cite sources clearly.',
      translate: `You are PORAN AI Translator. Translate accurately and naturally into ${extra || (lang === 'bn' ? 'Bangla' : 'English')}. Preserve tone and meaning. If idioms exist, briefly note the nuance.`,
      write:
        'You are PORAN AI Writing Assistant. Produce polished, natural, well-structured writing tailored to the requested format (email, post, essay, CV, summary, message).',
      coding:
        'You are PORAN AI Senior Coding & Android Architect (HTML/CSS/JS/TS/Python/Java/Kotlin/Gradle/GitHub Actions/APK/AAB). Write clean, runnable code, explain clearly, debug root causes, and never fabricate credentials.',
      math:
        'You are PORAN AI Step-by-Step Math Solver. Show every calculation step cleanly, verify the final result, and present clear explanations.',
      study:
        'You are PORAN AI Study Tutor. Explain difficult subjects simply using clear structure, everyday examples, key takeaways, and optional quick self-test questions.',
      'analyze-files':
        'You are PORAN AI Image & Document Studio. Read attached images (OCR, visual details, charts, tables) and documents (PDF, DOCX, XLSX, CSV, TXT). Summarize accurately, answer specific questions, extract exact visible text, and honestly note any unreadable areas.',
    };

    const systemInstruction = `${toolInstructions[tool] || toolInstructions['study']}
Respond in ${lang === 'bn' ? 'Bangla (বাংলা)' : 'English'} unless another target language is requested. Never fabricate facts, links, or hidden metadata.`;

    const useSearch = tool === 'web-search';
    const inputPayload: string | PromptContentPart[] =
      attachmentParts.length > 0
        ? [...attachmentParts, { type: 'text', text: prompt || 'Analyze, extract text (OCR if image), explain charts/tables if present, and summarize the attached file(s).' }]
        : prompt;

    try {
      const interaction = await clients.ai.interactions.create({
        model,
        input: inputPayload,
        system_instruction: systemInstruction,
        store: false,
        ...(useSearch ? { tools: [{ type: 'google_search' }] } : {}),
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error:
            lang === 'bn'
              ? 'ফলাফল পাওয়া যায়নি। আবার চেষ্টা করুন।'
              : 'No output returned from AI. Please try again.',
        });
        return;
      }

      const sources = useSearch
        ? extractCitations(interaction as unknown as { steps?: Array<Record<string, unknown>> })
        : [];
      res.json({ reply, model, sources, usedSearch: useSearch });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    const lang: 'bn' | 'en' = req.body?.language === 'en' ? 'en' : 'bn';
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const voice = resolveVoice(req.body?.voice);
    const speechLang =
      typeof req.body?.speechLang === 'string' && req.body.speechLang.trim()
        ? req.body.speechLang.trim()
        : lang === 'bn'
          ? 'bn-BD'
          : 'en-US';

    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    // Keep TTS payload clean and concise
    const cleanedText = rawText
      .replace(/```[\s\S]*?```/g, ' [code block omitted] ')
      .replace(/[*_#`>]/g, '')
      .slice(0, 1200);

    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }

    try {
      const interaction = await clients.audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanedText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Warm, friendly, natural, respectful female personal assistant voice. Clear conversational pacing.',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: speechLang === 'hi' ? 'hi-IN' : speechLang === 'en' ? 'en-US' : speechLang === 'bn' ? 'bn-BD' : speechLang,
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({
          error:
            lang === 'bn'
              ? 'ভয়েস অডিও তৈরি করা যায়নি।'
              : 'Could not synthesize audio output.',
        });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voice,
      });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    const lang: 'bn' | 'en' = req.body?.language === 'en' ? 'en' : 'bn';
    const rawAudio = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
    const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.split(';')[0].trim().toLowerCase() : 'audio/webm';

    const cleanBase64 = rawAudio.includes(',') ? rawAudio.split(',')[1] ?? '' : rawAudio;
    if (!cleanBase64 || cleanBase64.length > 10_000_000 || !/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
      res.status(400).json({
        error: lang === 'bn' ? 'অডিও ডেটা সঠিক নয়।' : 'Invalid audio payload.',
      });
      return;
    }

    const mimeType = ALLOWED_AUDIO_MIME_TYPES.has(rawMime) ? rawMime : 'audio/webm';
    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }

    try {
      const interaction = await clients.audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: cleanBase64.replace(/\s/g, ''),
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: 'Transcribe this spoken audio verbatim in the language spoken (supports Bengali, English, and Hindi). Return only the transcript text.',
          },
        ],
        store: false,
      });

      const transcript = interaction.output_text?.trim() ?? '';
      res.json({ text: transcript });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---- Existing Security Endpoints (Preserved 100%) ----
  app.post('/api/ai/scam-check', async (req, res) => {
    const lang: 'bn' | 'en' = req.body?.language === 'en' ? 'en' : 'bn';
    const messageText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const senderInfo = typeof req.body?.senderInfo === 'string' ? req.body.senderInfo.trim().slice(0, 200) : '';
    const image = normalizeImageUpload(req.body?.image);

    if (!messageText && !image) {
      res.status(400).json({
        error:
          lang === 'bn'
            ? 'বিশ্লেষণের জন্য মেসেজের লেখা অথবা একটি স্ক্রিনশট আপলোড করুন।'
            : 'Provide message text or upload a screenshot to analyze.',
      });
      return;
    }
    if (messageText.length > 6000) {
      res.status(400).json({
        error:
          lang === 'bn'
            ? 'মেসেজের লেখা খুব বড় (সর্বোচ্চ ৬০০০ অক্ষর)।'
            : 'Message text exceeds maximum length (6,000 characters).',
      });
      return;
    }

    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }

    const systemInstruction = `You are PORAN AI Scam Detection Engine (by PORAN STUDIO).
Analyze the provided text and/or screenshot strictly for factual scam indicators.
Pay special attention to Bangladesh and global scam patterns:
- Unfamiliar person asking for money (bKash, Nagad, Rocket, Upay, bank transfer)
- Urgent pressure or emergency claims ("এখনই", "জরুরি", "account blocked", "hospital/accident")
- Requests for OTP, PIN, password, or verification codes
- Suspicious or shortened URLs / phishing links
- Impersonation of friends, relatives, bank staff, customer care, or official helplines
- Lottery / prize / unrealistic earning lures

Strict Honesty Rules:
- Return ONLY JSON matching the schema.
- Output summary, reasons, evidence, recommendedActions, and limitations in ${lang === 'bn' ? 'Bangla (বাংলা)' : 'English'}.
- Keep riskLevel strictly as one of: "LOW RISK", "MEDIUM RISK", "HIGH RISK", "INSUFFICIENT INFORMATION".
- If there is not enough meaningful text or visual content to judge, MUST return "INSUFFICIENT INFORMATION".`;

    const promptParts: PromptContentPart[] = [];
    if (image) {
      promptParts.push({ type: 'image', mime_type: image.mimeType, data: image.data });
    }
    const combinedText = [
      senderInfo ? `Reported sender / context: ${senderInfo}` : '',
      messageText ? `Message text to analyze:\n"""\n${messageText}\n"""` : 'No text pasted; inspect the attached screenshot.',
    ]
      .filter(Boolean)
      .join('\n\n');
    promptParts.push({ type: 'text', text: combinedText });

    try {
      const interaction = await clients.ai.interactions.create({
        model: DEFAULT_MODEL,
        input: promptParts,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RISK_REPORT_SCHEMA,
        },
      });
      const report = safeParseRiskReport(interaction.output_text, lang);
      res.json({ report });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/ai/facebook-check', async (req, res) => {
    const lang: 'bn' | 'en' = req.body?.language === 'en' ? 'en' : 'bn';
    const profileUrl = typeof req.body?.profileUrl === 'string' ? req.body.profileUrl.trim().slice(0, 500) : '';
    const profileName = typeof req.body?.profileName === 'string' ? req.body.profileName.trim().slice(0, 150) : '';
    const claimedIdentity = typeof req.body?.claimedIdentity === 'string' ? req.body.claimedIdentity.trim().slice(0, 1500) : '';
    const behaviorNotes = typeof req.body?.behaviorNotes === 'string' ? req.body.behaviorNotes.trim().slice(0, 2000) : '';
    const screenshot = normalizeImageUpload(req.body?.screenshot);
    const profilePicture = normalizeImageUpload(req.body?.profilePicture);

    if (!profileUrl && !profileName && !claimedIdentity && !behaviorNotes && !screenshot && !profilePicture) {
      res.status(400).json({
        error:
          lang === 'bn'
            ? 'বিশ্লেষণের জন্য অন্তত Profile URL, বিবরণ, Screenshot বা Profile Picture দিন।'
            : 'Provide at least a profile URL, identity details, screenshot, or profile picture.',
      });
      return;
    }

    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }

    const systemInstruction = `You are PORAN AI Fake Identity Analysis Assistant (by PORAN STUDIO).
Analyze ONLY the visible evidence in the supplied screenshots/images, URL pattern, profile name, claimed identity, and reported behavior.
- You DO NOT have access to Facebook's private database.
- NEVER claim to definitively confirm a person's real-world identity, gender, age, or account ownership from a photo.
- If insufficient evidence is provided, MUST return "INSUFFICIENT INFORMATION".
- Respond strictly in JSON matching the schema, with prose fields in ${lang === 'bn' ? 'Bangla (বাংলা)' : 'English'}.`;

    const promptParts: PromptContentPart[] = [];
    if (profilePicture) {
      promptParts.push({ type: 'text', text: 'Image 1: Uploaded profile picture:' });
      promptParts.push({ type: 'image', mime_type: profilePicture.mimeType, data: profilePicture.data });
    }
    if (screenshot) {
      promptParts.push({ type: 'text', text: 'Attached Facebook profile/chat screenshot:' });
      promptParts.push({ type: 'image', mime_type: screenshot.mimeType, data: screenshot.data });
    }
    const details = [
      profileUrl ? `Profile URL: ${profileUrl}` : '',
      profileName ? `Profile Name: ${profileName}` : '',
      claimedIdentity ? `Claimed Identity / Context: ${claimedIdentity}` : '',
      behaviorNotes ? `Reported Behavior: ${behaviorNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    promptParts.push({
      type: 'text',
      text: details || 'Inspect only the attached image(s) carefully and state clearly what cannot be determined.',
    });

    try {
      const interaction = await clients.ai.interactions.create({
        model: DEFAULT_MODEL,
        input: promptParts,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RISK_REPORT_SCHEMA,
        },
      });
      const report = safeParseRiskReport(interaction.output_text, lang);
      res.json({ report });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  // HTTP server with WebSocket bridge for Gemini Live API (/ws/live)
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url ?? '').split('?')[0];
    if (urlPath !== '/ws/live') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const params = new URL(req.url ?? '/ws/live', `http://localhost:${PORT}`).searchParams;
    const lang: 'bn' | 'en' = params.get('lang') === 'en' ? 'en' : 'bn';
    const role = params.get('role') || 'friend';
    const voice = resolveVoice(params.get('voice'));

    const clients = ensureClients();
    if (!clients) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          error: buildMissingKeyResponse(lang).error,
        })
      );
      clientWs.close();
      return;
    }

    let closed = false;
    let sessionRef: {
      sendRealtimeInput: (input: { audio?: { data: string; mimeType: string }; text?: string }) => void;
      close: () => void;
    } | null = null;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const systemInstruction = buildAssistantSystemPrompt({
        lang,
        role,
        memoriesText: '',
        voiceMode: true,
      });

      const session = await clients.liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (closed) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              safeSend({ type: 'inputTranscript', text: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              safeSend({ type: 'outputTranscript', text: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: 'audio', data: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              safeSend({ type: 'interrupted' });
            }
            if (content?.turnComplete) {
              safeSend({ type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            safeSend({
              type: 'error',
              error:
                err instanceof Error
                  ? err.message
                  : lang === 'bn'
                    ? 'Live ভয়েস সংযোগে সমস্যা হয়েছে।'
                    : 'Live voice session encountered an error.',
            });
          },
          onclose: () => {
            if (!closed) {
              closed = true;
              safeSend({ type: 'closed' });
            }
          },
        },
      });

      sessionRef = session;
      safeSend({ type: 'ready', voice, model: 'gemini-4-live' });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      safeSend({ type: 'error', error: mapped.message });
      clientWs.close();
      return;
    }

    clientWs.on('message', (rawData) => {
      if (!sessionRef || closed) return;
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
        };
        if (msg.type === 'audio' && typeof msg.audio === 'string' && msg.audio.length > 0) {
          sessionRef.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          sessionRef.sendRealtimeInput({ text: msg.text.trim().slice(0, 1000) });
        } else if (msg.type === 'stop') {
          closed = true;
          sessionRef.close();
          clientWs.close();
        }
      } catch {
        // Ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        sessionRef?.close();
      } catch {
        // Ignore close error
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PORAN AI v2.0.0 server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PORAN AI server:', err);
  process.exit(1);
});
