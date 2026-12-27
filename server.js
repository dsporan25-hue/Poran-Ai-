// server.ts
import "dotenv/config";
import express from "express";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Modality } from "@google/genai";
import { WebSocketServer } from "ws";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var DEFAULT_MODEL = "gemini-helium";
var ALLOWED_MODELS = /* @__PURE__ */ new Set([
  "gemini-helium",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite"
]);
var ALLOWED_VOICES = /* @__PURE__ */ new Set(["Kore", "Zephyr"]);
var ALLOWED_IMAGE_MIME_TYPES = /* @__PURE__ */ new Set([
  "image/png",
  "image/jpeg",
  "image/webp"
]);
var ALLOWED_AUDIO_MIME_TYPES = /* @__PURE__ */ new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav"
]);
var RISK_REPORT_SCHEMA = {
  type: "object",
  properties: {
    riskLevel: {
      type: "string",
      enum: ["LOW RISK", "MEDIUM RISK", "HIGH RISK", "INSUFFICIENT INFORMATION"],
      description: "Final calibrated risk assessment category."
    },
    summary: {
      type: "string",
      description: "Short, plain-language summary in the requested language."
    },
    reasons: {
      type: "array",
      items: { type: "string" },
      description: "Concrete factual reasons behind the assigned risk level."
    },
    evidence: {
      type: "array",
      items: { type: "string" },
      description: "Exact phrases, visible indicators, or URLs extracted strictly from the user input."
    },
    recommendedActions: {
      type: "array",
      items: { type: "string" },
      description: "Practical, safe next steps for the user."
    },
    limitations: {
      type: "string",
      description: "Explicit statement of what cannot be confirmed from the provided input."
    }
  },
  required: ["riskLevel", "summary", "reasons", "evidence", "recommendedActions", "limitations"]
};
function getApiKey() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return apiKey;
}
var cachedKey = null;
var sharedAi = null;
var sharedAudioAi = null;
var sharedLiveAi = null;
function ensureClients() {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  if (cachedKey !== apiKey || !sharedAi || !sharedAudioAi || !sharedLiveAi) {
    cachedKey = apiKey;
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    sharedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    sharedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
  }
  return { ai: sharedAi, audioAi: sharedAudioAi, liveAi: sharedLiveAi };
}
function resolveModel(raw) {
  if (typeof raw === "string" && ALLOWED_MODELS.has(raw.trim())) {
    return raw.trim();
  }
  return DEFAULT_MODEL;
}
function resolveVoice(raw) {
  if (typeof raw === "string" && ALLOWED_VOICES.has(raw.trim())) {
    return raw.trim();
  }
  return "Kore";
}
function normalizeImageUpload(raw) {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw;
  if (typeof candidate.mimeType !== "string" || typeof candidate.data !== "string") {
    return null;
  }
  const mimeType = candidate.mimeType.trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return null;
  }
  const base64Clean = candidate.data.includes(",") ? candidate.data.split(",")[1] ?? "" : candidate.data;
  if (!base64Clean || base64Clean.length > 105e5) {
    return null;
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64Clean)) {
    return null;
  }
  return {
    mimeType,
    data: base64Clean.replace(/\s/g, "")
  };
}
function normalizeChatAttachments(raw) {
  if (!Array.isArray(raw)) return [];
  const parts = [];
  for (const item of raw.slice(0, 3)) {
    if (!item || typeof item !== "object") continue;
    const att = item;
    const fileName = typeof att.name === "string" ? att.name.trim().slice(0, 120) : "attachment";
    if (att.kind === "image" && typeof att.dataBase64 === "string") {
      const img = normalizeImageUpload({ mimeType: att.mimeType, data: att.dataBase64 });
      if (img) {
        parts.push({ type: "text", text: `[Attached Image: ${fileName}]` });
        parts.push({ type: "image", mime_type: img.mimeType, data: img.data });
      }
    } else if (att.kind === "pdf" && typeof att.dataBase64 === "string") {
      const base64Clean = att.dataBase64.includes(",") ? att.dataBase64.split(",")[1] ?? "" : att.dataBase64;
      if (base64Clean && base64Clean.length <= 105e5 && /^[A-Za-z0-9+/=\s]+$/.test(base64Clean)) {
        parts.push({ type: "text", text: `[Attached PDF Document: ${fileName}]` });
        parts.push({
          type: "document",
          mime_type: "application/pdf",
          data: base64Clean.replace(/\s/g, "")
        });
      }
    } else if (att.kind === "text" && typeof att.extractedText === "string" && att.extractedText.trim()) {
      parts.push({
        type: "text",
        text: `[Attached Document Content: ${fileName}]
"""
${att.extractedText.trim().slice(0, 28e3)}
"""`
      });
    }
  }
  return parts;
}
function extractCitations(interaction) {
  const byUrl = /* @__PURE__ */ new Map();
  for (const step of interaction.steps ?? []) {
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === "text" && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === "url_citation" && typeof ann.url === "string" && /^https?:\/\//i.test(ann.url)) {
              if (!byUrl.has(ann.url)) {
                byUrl.set(ann.url, { url: ann.url, title: typeof ann.title === "string" ? ann.title : void 0 });
              }
            }
          }
        }
      }
    }
  }
  return Array.from(byUrl.values()).slice(0, 8);
}
function extractErrorMessage(err, lang) {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      status: 403,
      message: lang === "bn" ? "AI \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8\u09C7\u09B0 API Key \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC \u09AC\u09BE \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u09A8\u09C7\u0987\u0964 Settings > Secrets \u09AA\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09C1\u09A8\u0964" : "The AI API key is invalid or lacks permission. Please verify it in Settings > Secrets."
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: lang === "bn" ? "AI \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8\u09C7\u09B0 \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0\u09C7\u09B0 \u09B8\u09C0\u09AE\u09BE \u09B8\u09BE\u09AE\u09AF\u09BC\u09BF\u0995\u09AD\u09BE\u09AC\u09C7 \u09AA\u09C2\u09B0\u09CD\u09A3 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964 \u0995\u09BF\u099B\u09C1\u0995\u09CD\u09B7\u09A3 \u09AA\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" : "AI service rate limit reached. Please wait a moment and try again."
    };
  }
  return {
    status: 502,
    message: lang === "bn" ? "AI \u09AC\u09BF\u09B6\u09CD\u09B2\u09C7\u09B7\u09A3 \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964 \u0987\u09A8\u09CD\u099F\u09BE\u09B0\u09A8\u09C7\u099F \u09B8\u0982\u09AF\u09CB\u0997 \u09AC\u09BE \u0995\u09BF\u099B\u09C1\u0995\u09CD\u09B7\u09A3 \u09AA\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" : "Unable to complete AI request right now. Please retry shortly."
  };
}
function safeParseRiskReport(rawText, fallbackLang) {
  if (!rawText) throw new Error("Empty AI response");
  const cleaned = rawText.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned);
  const validLevels = /* @__PURE__ */ new Set([
    "LOW RISK",
    "MEDIUM RISK",
    "HIGH RISK",
    "INSUFFICIENT INFORMATION"
  ]);
  const riskLevel = typeof parsed.riskLevel === "string" && validLevels.has(parsed.riskLevel) ? parsed.riskLevel : "INSUFFICIENT INFORMATION";
  const toStringArray = (val) => Array.isArray(val) ? val.filter((item) => typeof item === "string" && item.trim().length > 0).slice(0, 8) : [];
  return {
    riskLevel,
    summary: typeof parsed.summary === "string" && parsed.summary.trim() ? parsed.summary.trim() : fallbackLang === "bn" ? "\u09AA\u09B0\u09CD\u09AF\u09BE\u09AA\u09CD\u09A4 \u09A4\u09A5\u09CD\u09AF \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" : "Insufficient information to determine risk.",
    reasons: toStringArray(parsed.reasons),
    evidence: toStringArray(parsed.evidence),
    recommendedActions: toStringArray(parsed.recommendedActions),
    limitations: typeof parsed.limitations === "string" ? parsed.limitations.trim() : "",
    source: "gemini",
    analyzedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function buildMissingKeyResponse(lang) {
  return {
    error: lang === "bn" ? "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 GEMINI_API_KEY \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964 Settings > Secrets \u09AA\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2\u09C7 API Key \u0995\u09A8\u09AB\u09BF\u0997\u09BE\u09B0 \u0995\u09B0\u09B2\u09C7 AI \u099A\u09BE\u09B2\u09C1 \u09B9\u09AC\u09C7\u0964" : "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable AI features.",
    code: "AI_KEY_MISSING"
  };
}
function buildAssistantSystemPrompt(params) {
  const roleDesc = params.role === "friend" ? "Adopt the persona of a warm, respectful, intelligent AI Friend: natural conversational warmth, light appropriate humor, empathetic listening, and practical support." : params.role === "intelligent" ? "Adopt the persona of an Intelligent Analyst & Problem Solver: structured step-by-step reasoning, clear explanations of complex concepts, balanced trade-offs, and concise clarity." : "Adopt the persona of a calm, dependable Personal Assistant: action-oriented guidance, planning, reminders, productivity, daily task help, and personal digital safety.";
  const languageRule = params.lang === "bn" ? "Respond primarily in natural, friendly, respectful Bangla (\u09AC\u09BE\u0982\u09B2\u09BE), unless the user writes in another language (such as English or Hindi) \u2014 in which case reply in the user\u2019s language seamlessly. Keep technical terms like OTP, Android, Gradle, WhatsApp, IMO, bKash, Nagad readable." : "Reply in the same language the user uses (default English; fluent in Bangla, Hindi, and other major languages).";
  const voiceRule = params.voiceMode ? "\n- VOICE OUTPUT MODE: Keep replies natural, warm, concise, and easy to speak aloud (avoid heavy markdown tables, raw URLs, or excessive symbol clutter)." : "";
  const memorySection = params.memoriesText ? `

User-Saved Personal Memories (respect these silently without awkwardly reciting them):
${params.memoriesText}` : "";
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
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16mb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.get("/api/health", (_req, res) => {
    const clients = ensureClients();
    res.json({
      ok: true,
      aiConfigured: Boolean(clients),
      liveVoiceConfigured: Boolean(clients),
      ttsConfigured: Boolean(clients),
      models: Array.from(ALLOWED_MODELS),
      defaultModel: DEFAULT_MODEL,
      version: "2.0.0"
    });
  });
  app.post("/api/ai/chat", async (req, res) => {
    const lang = req.body?.language === "en" ? "en" : "bn";
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
    const model = resolveModel(req.body?.model);
    const role = typeof req.body?.assistantRole === "string" ? req.body.assistantRole : "assistant";
    const useWebSearch = Boolean(req.body?.useWebSearch);
    const voiceMode = Boolean(req.body?.voiceMode);
    const memoriesText = typeof req.body?.memoriesText === "string" ? req.body.memoriesText.trim().slice(0, 3e3) : "";
    const attachmentParts = normalizeChatAttachments(req.body?.attachments);
    if (!message && attachmentParts.length === 0 || message.length > 8e3) {
      res.status(400).json({
        error: lang === "bn" ? "\u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u098F\u0995\u099F\u09BF \u09AC\u09C8\u09A7 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09B2\u09BF\u0996\u09C1\u09A8 \u09AC\u09BE \u09AB\u09BE\u0987\u09B2 \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09C1\u09A8 (\u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09EE\u09E6\u09E6\u09E6 \u0985\u0995\u09CD\u09B7\u09B0)\u0964" : "Please enter a valid message or attach a supported file (max 8,000 characters)."
      });
      return;
    }
    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }
    const sanitizedHistory = rawHistory.filter(
      (item) => Boolean(item) && typeof item === "object" && (item.role === "user" || item.role === "assistant") && typeof item.text === "string" && item.text.trim().length > 0
    ).slice(-14);
    const systemInstruction = buildAssistantSystemPrompt({
      lang,
      role,
      memoriesText,
      voiceMode
    });
    const transcriptContext = sanitizedHistory.length > 0 ? sanitizedHistory.map(
      (t) => `${t.role === "user" ? "User" : "PORAN AI"}: ${t.text.slice(0, 1200)}`
    ).join("\n") : "";
    const promptText = transcriptContext ? `Previous conversation context:
${transcriptContext}

Latest User Message:
${message || "Please inspect and summarize the attached file(s)."}` : message || "Please inspect and summarize the attached file(s).";
    const inputPayload = attachmentParts.length > 0 ? [...attachmentParts, { type: "text", text: promptText }] : promptText;
    let sources = [];
    let usedSearch = false;
    let searchUnavailableNote;
    try {
      const interaction = await clients.ai.interactions.create({
        model,
        input: inputPayload,
        system_instruction: systemInstruction,
        store: false,
        ...useWebSearch ? { tools: [{ type: "google_search" }] } : {}
      });
      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: lang === "bn" ? "AI \u09A5\u09C7\u0995\u09C7 \u0989\u09A4\u09CD\u09A4\u09B0 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" : "No response text returned from AI. Please try again."
        });
        return;
      }
      if (useWebSearch) {
        sources = extractCitations(interaction);
        usedSearch = true;
      }
      res.json({ reply, model, sources, usedSearch, searchUnavailableNote });
    } catch (err) {
      if (useWebSearch) {
        try {
          const fallback = await clients.ai.interactions.create({
            model,
            input: inputPayload,
            system_instruction: systemInstruction,
            store: false
          });
          const reply = fallback.output_text?.trim();
          if (reply) {
            searchUnavailableNote = lang === "bn" ? "\u098F\u0987 \u09AE\u09C1\u09B9\u09C2\u09B0\u09CD\u09A4\u09C7 \u09B2\u09BE\u0987\u09AD \u0993\u09AF\u09BC\u09C7\u09AC\u09C7 \u09B8\u09BE\u09B0\u09CD\u099A \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF \u2014 \u09A8\u09BF\u099A\u09C7\u09B0 \u0989\u09A4\u09CD\u09A4\u09B0\u099F\u09BF \u09AE\u09A1\u09C7\u09B2\u09C7\u09B0 \u09A8\u09BF\u099C\u09B8\u09CD\u09AC \u099C\u09CD\u099E\u09BE\u09A8 \u09A5\u09C7\u0995\u09C7 \u09A6\u09C7\u0993\u09AF\u09BC\u09BE \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964" : "Live web search was unavailable for this request \u2014 answered from model knowledge.";
            res.json({ reply, model, sources: [], usedSearch: false, searchUnavailableNote });
            return;
          }
        } catch {
        }
      }
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
  app.post("/api/ai/tool", async (req, res) => {
    const lang = req.body?.language === "en" ? "en" : "bn";
    const tool = typeof req.body?.tool === "string" ? req.body.tool.trim() : "general";
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const extra = typeof req.body?.extra === "string" ? req.body.extra.trim().slice(0, 200) : "";
    const model = resolveModel(req.body?.model);
    const attachmentParts = normalizeChatAttachments(req.body?.attachments);
    if (!prompt && attachmentParts.length === 0 || prompt.length > 1e4) {
      res.status(400).json({
        error: lang === "bn" ? "\u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u0987\u09A8\u09AA\u09C1\u099F \u09B2\u09BF\u0996\u09C1\u09A8 \u09AC\u09BE \u09B8\u09AE\u09B0\u09CD\u09A5\u09BF\u09A4 \u09AB\u09BE\u0987\u09B2 \u0986\u09AA\u09B2\u09CB\u09A1 \u0995\u09B0\u09C1\u09A8\u0964" : "Please provide input text or attach a supported file."
      });
      return;
    }
    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }
    const toolInstructions = {
      "web-search": "You are PORAN AI Web Research Engine. Search Google for up-to-date information, synthesize accurately, separate verified facts from uncertainty, and cite sources clearly.",
      translate: `You are PORAN AI Translator. Translate accurately and naturally into ${extra || (lang === "bn" ? "Bangla" : "English")}. Preserve tone and meaning. If idioms exist, briefly note the nuance.`,
      write: "You are PORAN AI Writing Assistant. Produce polished, natural, well-structured writing tailored to the requested format (email, post, essay, CV, summary, message).",
      coding: "You are PORAN AI Senior Coding & Android Architect (HTML/CSS/JS/TS/Python/Java/Kotlin/Gradle/GitHub Actions/APK/AAB). Write clean, runnable code, explain clearly, debug root causes, and never fabricate credentials.",
      math: "You are PORAN AI Step-by-Step Math Solver. Show every calculation step cleanly, verify the final result, and present clear explanations.",
      study: "You are PORAN AI Study Tutor. Explain difficult subjects simply using clear structure, everyday examples, key takeaways, and optional quick self-test questions.",
      "analyze-files": "You are PORAN AI Image & Document Studio. Read attached images (OCR, visual details, charts, tables) and documents (PDF, DOCX, XLSX, CSV, TXT). Summarize accurately, answer specific questions, extract exact visible text, and honestly note any unreadable areas."
    };
    const systemInstruction = `${toolInstructions[tool] || toolInstructions["study"]}
Respond in ${lang === "bn" ? "Bangla (\u09AC\u09BE\u0982\u09B2\u09BE)" : "English"} unless another target language is requested. Never fabricate facts, links, or hidden metadata.`;
    const useSearch = tool === "web-search";
    const inputPayload = attachmentParts.length > 0 ? [...attachmentParts, { type: "text", text: prompt || "Analyze, extract text (OCR if image), explain charts/tables if present, and summarize the attached file(s)." }] : prompt;
    try {
      const interaction = await clients.ai.interactions.create({
        model,
        input: inputPayload,
        system_instruction: systemInstruction,
        store: false,
        ...useSearch ? { tools: [{ type: "google_search" }] } : {}
      });
      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: lang === "bn" ? "\u09AB\u09B2\u09BE\u09AB\u09B2 \u09AA\u09BE\u0993\u09AF\u09BC\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" : "No output returned from AI. Please try again."
        });
        return;
      }
      const sources = useSearch ? extractCitations(interaction) : [];
      res.json({ reply, model, sources, usedSearch: useSearch });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
  app.post("/api/ai/tts", async (req, res) => {
    const lang = req.body?.language === "en" ? "en" : "bn";
    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const voice = resolveVoice(req.body?.voice);
    const speechLang = typeof req.body?.speechLang === "string" && req.body.speechLang.trim() ? req.body.speechLang.trim() : lang === "bn" ? "bn-BD" : "en-US";
    if (!rawText) {
      res.status(400).json({ error: "Text is required for speech synthesis." });
      return;
    }
    const cleanedText = rawText.replace(/```[\s\S]*?```/g, " [code block omitted] ").replace(/[*_#`>]/g, "").slice(0, 1200);
    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }
    try {
      const interaction = await clients.audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text: cleanedText,
            annotations: [
              {
                type: "speech_metadata",
                style: "Warm, friendly, natural, respectful female personal assistant voice. Clear conversational pacing."
              }
            ]
          }
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: speechLang === "hi" ? "hi-IN" : speechLang === "en" ? "en-US" : speechLang === "bn" ? "bn-BD" : speechLang,
              voice
            }
          ]
        },
        store: false
      });
      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({
          error: lang === "bn" ? "\u09AD\u09AF\u09BC\u09C7\u09B8 \u0985\u09A1\u09BF\u0993 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09AF\u09BE\u09AF\u09BC\u09A8\u09BF\u0964" : "Could not synthesize audio output."
        });
        return;
      }
      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
        voice
      });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
  app.post("/api/ai/transcribe", async (req, res) => {
    const lang = req.body?.language === "en" ? "en" : "bn";
    const rawAudio = typeof req.body?.audioBase64 === "string" ? req.body.audioBase64 : "";
    const rawMime = typeof req.body?.mimeType === "string" ? req.body.mimeType.split(";")[0].trim().toLowerCase() : "audio/webm";
    const cleanBase64 = rawAudio.includes(",") ? rawAudio.split(",")[1] ?? "" : rawAudio;
    if (!cleanBase64 || cleanBase64.length > 1e7 || !/^[A-Za-z0-9+/=\s]+$/.test(cleanBase64)) {
      res.status(400).json({
        error: lang === "bn" ? "\u0985\u09A1\u09BF\u0993 \u09A1\u09C7\u099F\u09BE \u09B8\u09A0\u09BF\u0995 \u09A8\u09AF\u09BC\u0964" : "Invalid audio payload."
      });
      return;
    }
    const mimeType = ALLOWED_AUDIO_MIME_TYPES.has(rawMime) ? rawMime : "audio/webm";
    const clients = ensureClients();
    if (!clients) {
      res.status(503).json(buildMissingKeyResponse(lang));
      return;
    }
    try {
      const interaction = await clients.audioAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: cleanBase64.replace(/\s/g, ""),
            mime_type: mimeType
          },
          {
            type: "text",
            text: "Transcribe this spoken audio verbatim in the language spoken (supports Bengali, English, and Hindi). Return only the transcript text."
          }
        ],
        store: false
      });
      const transcript = interaction.output_text?.trim() ?? "";
      res.json({ text: transcript });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
  app.post("/api/ai/scam-check", async (req, res) => {
    const lang = req.body?.language === "en" ? "en" : "bn";
    const messageText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const senderInfo = typeof req.body?.senderInfo === "string" ? req.body.senderInfo.trim().slice(0, 200) : "";
    const image = normalizeImageUpload(req.body?.image);
    if (!messageText && !image) {
      res.status(400).json({
        error: lang === "bn" ? "\u09AC\u09BF\u09B6\u09CD\u09B2\u09C7\u09B7\u09A3\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09AE\u09C7\u09B8\u09C7\u099C\u09C7\u09B0 \u09B2\u09C7\u0996\u09BE \u0985\u09A5\u09AC\u09BE \u098F\u0995\u099F\u09BF \u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8\u09B6\u099F \u0986\u09AA\u09B2\u09CB\u09A1 \u0995\u09B0\u09C1\u09A8\u0964" : "Provide message text or upload a screenshot to analyze."
      });
      return;
    }
    if (messageText.length > 6e3) {
      res.status(400).json({
        error: lang === "bn" ? "\u09AE\u09C7\u09B8\u09C7\u099C\u09C7\u09B0 \u09B2\u09C7\u0996\u09BE \u0996\u09C1\u09AC \u09AC\u09A1\u09BC (\u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09EC\u09E6\u09E6\u09E6 \u0985\u0995\u09CD\u09B7\u09B0)\u0964" : "Message text exceeds maximum length (6,000 characters)."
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
- Urgent pressure or emergency claims ("\u098F\u0996\u09A8\u0987", "\u099C\u09B0\u09C1\u09B0\u09BF", "account blocked", "hospital/accident")
- Requests for OTP, PIN, password, or verification codes
- Suspicious or shortened URLs / phishing links
- Impersonation of friends, relatives, bank staff, customer care, or official helplines
- Lottery / prize / unrealistic earning lures

Strict Honesty Rules:
- Return ONLY JSON matching the schema.
- Output summary, reasons, evidence, recommendedActions, and limitations in ${lang === "bn" ? "Bangla (\u09AC\u09BE\u0982\u09B2\u09BE)" : "English"}.
- Keep riskLevel strictly as one of: "LOW RISK", "MEDIUM RISK", "HIGH RISK", "INSUFFICIENT INFORMATION".
- If there is not enough meaningful text or visual content to judge, MUST return "INSUFFICIENT INFORMATION".`;
    const promptParts = [];
    if (image) {
      promptParts.push({ type: "image", mime_type: image.mimeType, data: image.data });
    }
    const combinedText = [
      senderInfo ? `Reported sender / context: ${senderInfo}` : "",
      messageText ? `Message text to analyze:
"""
${messageText}
"""` : "No text pasted; inspect the attached screenshot."
    ].filter(Boolean).join("\n\n");
    promptParts.push({ type: "text", text: combinedText });
    try {
      const interaction = await clients.ai.interactions.create({
        model: DEFAULT_MODEL,
        input: promptParts,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: RISK_REPORT_SCHEMA
        }
      });
      const report = safeParseRiskReport(interaction.output_text, lang);
      res.json({ report });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
  app.post("/api/ai/facebook-check", async (req, res) => {
    const lang = req.body?.language === "en" ? "en" : "bn";
    const profileUrl = typeof req.body?.profileUrl === "string" ? req.body.profileUrl.trim().slice(0, 500) : "";
    const profileName = typeof req.body?.profileName === "string" ? req.body.profileName.trim().slice(0, 150) : "";
    const claimedIdentity = typeof req.body?.claimedIdentity === "string" ? req.body.claimedIdentity.trim().slice(0, 1500) : "";
    const behaviorNotes = typeof req.body?.behaviorNotes === "string" ? req.body.behaviorNotes.trim().slice(0, 2e3) : "";
    const screenshot = normalizeImageUpload(req.body?.screenshot);
    const profilePicture = normalizeImageUpload(req.body?.profilePicture);
    if (!profileUrl && !profileName && !claimedIdentity && !behaviorNotes && !screenshot && !profilePicture) {
      res.status(400).json({
        error: lang === "bn" ? "\u09AC\u09BF\u09B6\u09CD\u09B2\u09C7\u09B7\u09A3\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u0985\u09A8\u09CD\u09A4\u09A4 Profile URL, \u09AC\u09BF\u09AC\u09B0\u09A3, Screenshot \u09AC\u09BE Profile Picture \u09A6\u09BF\u09A8\u0964" : "Provide at least a profile URL, identity details, screenshot, or profile picture."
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
- Respond strictly in JSON matching the schema, with prose fields in ${lang === "bn" ? "Bangla (\u09AC\u09BE\u0982\u09B2\u09BE)" : "English"}.`;
    const promptParts = [];
    if (profilePicture) {
      promptParts.push({ type: "text", text: "Image 1: Uploaded profile picture:" });
      promptParts.push({ type: "image", mime_type: profilePicture.mimeType, data: profilePicture.data });
    }
    if (screenshot) {
      promptParts.push({ type: "text", text: "Attached Facebook profile/chat screenshot:" });
      promptParts.push({ type: "image", mime_type: screenshot.mimeType, data: screenshot.data });
    }
    const details = [
      profileUrl ? `Profile URL: ${profileUrl}` : "",
      profileName ? `Profile Name: ${profileName}` : "",
      claimedIdentity ? `Claimed Identity / Context: ${claimedIdentity}` : "",
      behaviorNotes ? `Reported Behavior: ${behaviorNotes}` : ""
    ].filter(Boolean).join("\n");
    promptParts.push({
      type: "text",
      text: details || "Inspect only the attached image(s) carefully and state clearly what cannot be determined."
    });
    try {
      const interaction = await clients.ai.interactions.create({
        model: DEFAULT_MODEL,
        input: promptParts,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: RISK_REPORT_SCHEMA
        }
      });
      const report = safeParseRiskReport(interaction.output_text, lang);
      res.json({ report });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    const urlPath = (req.url ?? "").split("?")[0];
    if (urlPath !== "/ws/live") {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  });
  wss.on("connection", async (clientWs, req) => {
    const params = new URL(req.url ?? "/ws/live", `http://localhost:${PORT}`).searchParams;
    const lang = params.get("lang") === "en" ? "en" : "bn";
    const role = params.get("role") || "friend";
    const voice = resolveVoice(params.get("voice"));
    const clients = ensureClients();
    if (!clients) {
      clientWs.send(
        JSON.stringify({
          type: "error",
          error: buildMissingKeyResponse(lang).error
        })
      );
      clientWs.close();
      return;
    }
    let closed = false;
    let sessionRef = null;
    const safeSend = (payload) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };
    try {
      const systemInstruction = buildAssistantSystemPrompt({
        lang,
        role,
        memoriesText: "",
        voiceMode: true
      });
      const session = await clients.liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } }
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction
        },
        callbacks: {
          onmessage: (message) => {
            if (closed) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              safeSend({ type: "inputTranscript", text: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              safeSend({ type: "outputTranscript", text: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ type: "audio", data: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              safeSend({ type: "interrupted" });
            }
            if (content?.turnComplete) {
              safeSend({ type: "turnComplete" });
            }
          },
          onerror: (err) => {
            safeSend({
              type: "error",
              error: err instanceof Error ? err.message : lang === "bn" ? "Live \u09AD\u09AF\u09BC\u09C7\u09B8 \u09B8\u0982\u09AF\u09CB\u0997\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964" : "Live voice session encountered an error."
            });
          },
          onclose: () => {
            if (!closed) {
              closed = true;
              safeSend({ type: "closed" });
            }
          }
        }
      });
      sessionRef = session;
      safeSend({ type: "ready", voice, model: "gemini-4-live" });
    } catch (err) {
      const mapped = extractErrorMessage(err, lang);
      safeSend({ type: "error", error: mapped.message });
      clientWs.close();
      return;
    }
    clientWs.on("message", (rawData) => {
      if (!sessionRef || closed) return;
      try {
        const msg = JSON.parse(rawData.toString());
        if (msg.type === "audio" && typeof msg.audio === "string" && msg.audio.length > 0) {
          sessionRef.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" }
          });
        } else if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim()) {
          sessionRef.sendRealtimeInput({ text: msg.text.trim().slice(0, 1e3) });
        } else if (msg.type === "stop") {
          closed = true;
          sessionRef.close();
          clientWs.close();
        }
      } catch {
      }
    });
    clientWs.on("close", () => {
      closed = true;
      try {
        sessionRef?.close();
      } catch {
      }
    });
  });
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`PORAN AI v2.0.0 server listening on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start PORAN AI server:", err);
  process.exit(1);
});
