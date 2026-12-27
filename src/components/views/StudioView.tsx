import { useRef, useState } from 'react';
import {
  Camera,
  FileImage,
  FileText,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AIModelId, AppLanguage, PreparedAttachment } from '../../types';
import { prepareFileAttachment, SUPPORTED_FILE_ACCEPT } from '../../utils/fileReader';
import type { UploadedImageAsset } from '../ImageUploadField';
import { createId } from '../../utils/storage';

interface StudioViewProps {
  language: AppLanguage;
  model: AIModelId;
  onOpenCamera: (cb: (asset: UploadedImageAsset) => void) => void;
}

export function StudioView({ language, model, onOpenCamera }: StudioViewProps) {
  const isBn = language === 'bn';
  const [attachments, setAttachments] = useState<PreparedAttachment[]>([]);
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList) return;
    setError(null);
    const incoming = Array.from(fileList).slice(0, Math.max(0, 3 - attachments.length));
    for (const file of incoming) {
      try {
        const prepared = await prepareFileAttachment(file, isBn);
        setAttachments((prev) => [...prev, prepared].slice(0, 3));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'File error');
      }
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleCameraCapture = () => {
    if (attachments.length >= 3) return;
    onOpenCamera((asset) => {
      const next: PreparedAttachment = {
        id: createId('att'),
        name: asset.name || 'camera-capture.jpg',
        mimeType: asset.mimeType,
        sizeBytes: Math.round((asset.base64.length * 3) / 4),
        kind: 'image',
        dataBase64: asset.base64,
        previewDataUrl: asset.dataUrl,
      };
      setAttachments((prev) => [...prev, next].slice(0, 3));
    });
  };

  const runAnalysis = async (customPrompt?: string) => {
    const q = (customPrompt ?? prompt).trim();
    if (attachments.length === 0 && !q) {
      setError(
        isBn ? 'অন্তত একটি ফাইল আপলোড করুন বা প্রশ্ন লিখুন।' : 'Upload a file or enter a question.'
      );
      return;
    }
    setLoading(true);
    setError(null);
    setResult('');
    try {
      const res = await fetch('/api/ai/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tool: 'analyze-files',
          language,
          model,
          prompt:
            q ||
            (isBn
              ? 'সংযুক্ত ফাইল/ছবিগুলো বিশ্লেষণ করুন, টেক্সট থাকলে OCR করে বের করুন, চার্ট/টেবিল ব্যাখ্যা করুন এবং মূল সারসংক্ষেপ দিন।'
              : 'Analyze the attached file(s), extract visible text (OCR), explain charts/tables, and summarize clearly.'),
          attachments: attachments.map((a) => ({
            name: a.name,
            kind: a.kind,
            mimeType: a.mimeType,
            dataBase64: a.dataBase64,
            extractedText: a.extractedText,
          })),
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setError(data.error || (isBn ? 'বিশ্লেষণ ব্যর্থ হয়েছে।' : 'Analysis failed.'));
      } else {
        setResult(data.reply);
      }
    } catch {
      setError(isBn ? 'সার্ভারের সাথে সংযোগ করা যায়নি।' : 'Server connection failed.');
    } finally {
      setLoading(false);
    }
  };

  const quickActions = isBn
    ? [
        'এই ছবির সব লেখা হুবহু বের করুন (OCR)',
        'ডকুমেন্টটির মূল সারসংক্ষেপ পয়েন্ট আকারে দিন',
        'চার্ট বা টেবিলের তথ্য সহজভাবে ব্যাখ্যা করুন',
      ]
    : [
        'Extract all text verbatim from this image (OCR)',
        'Summarize this document in key bullet points',
        'Explain any charts, tables, or numbers clearly',
      ];

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-[#F8FAFC]">
          <FileImage className="h-6 w-6 text-[#10B981]" aria-hidden="true" />
          {isBn ? 'ইমেজ ও ফাইল স্টুডিও' : 'Image & File Studio'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'JPG, PNG, WEBP, PDF, DOCX, XLS, XLSX, TXT ও CSV — একসাথে সর্বোচ্চ ৩টি ফাইল বিশ্লেষণ, OCR ও প্রশ্নোত্তর।'
            : 'Upload up to 3 files (JPG, PNG, WEBP, PDF, DOCX, XLS, XLSX, TXT, CSV) for OCR, summaries, chart analysis, and Q&A.'}
        </p>
      </header>

      <section className="space-y-4 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6">
        <div className="flex flex-wrap gap-3">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={SUPPORTED_FILE_ACCEPT}
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            disabled={attachments.length >= 3}
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {isBn ? 'ফাইল আপলোড করুন' : 'Upload files'}
          </button>
          <button
            type="button"
            disabled={attachments.length >= 3}
            onClick={handleCameraCapture}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#1E2D45] bg-[#151F30] px-4 text-sm font-medium text-[#F8FAFC] hover:border-[#2F4361] disabled:opacity-50"
          >
            <Camera className="h-4 w-4 text-[#34D399]" />
            {isBn ? 'ক্যামেরা থেকে ছবি' : 'Capture photo'}
          </button>
        </div>

        {attachments.length > 0 && (
          <div className="grid gap-2.5 sm:grid-cols-3">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-3 rounded-xl border border-[#1E2D45] bg-[#070B12] p-3"
              >
                {att.previewDataUrl ? (
                  <img
                    src={att.previewDataUrl}
                    alt={att.name}
                    className="h-10 w-10 rounded-lg object-cover shrink-0"
                  />
                ) : (
                  <FileText className="h-8 w-8 text-[#34D399] shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#F8FAFC]">{att.name}</p>
                  <p className="font-mono text-[10px] text-[#94A3B8]">
                    {(att.sizeBytes / 1024).toFixed(1)} KB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                  aria-label={isBn ? 'ফাইল সরান' : 'Remove file'}
                  className="text-[#94A3B8] hover:text-[#F87171]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            isBn
              ? 'ফাইল বা ছবি সম্পর্কে কী জানতে চান? (ফাঁকা রাখলে স্বয়ংক্রিয়ভাবে সারসংক্ষেপ ও OCR করবে)'
              : 'Ask anything about the attached file(s) or leave blank for auto summary & OCR...'
          }
          className="w-full resize-none rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 py-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
        />

        <div className="flex flex-wrap gap-2">
          {quickActions.map((qa) => (
            <button
              key={qa}
              type="button"
              onClick={() => runAnalysis(qa)}
              disabled={loading}
              className="min-h-[36px] rounded-lg border border-[#1E2D45] bg-[#151F30] px-3 text-xs text-[#E2E8F0] hover:border-[#10B981]/60"
            >
              {qa}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => runAnalysis()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {isBn ? 'বিশ্লেষণ শুরু করুন' : 'Analyze now'}
        </button>

        {error && (
          <div role="alert" className="rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-3 text-xs text-[#FCA5A5]">
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-[#1E2D45] bg-[#070B12] p-4 text-sm leading-relaxed text-[#E2E8F0] whitespace-pre-wrap">
            {result}
          </div>
        )}
      </section>

      {/* Honest Image Generation / Editing Availability Notice */}
      <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 space-y-2">
        <div className="flex items-center gap-2.5 text-[#F8FAFC]">
          <ImagePlus className="h-5 w-5 text-[#FBBF24]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">
            {isBn ? 'AI ইমেজ জেনারেশন ও এডিটিং' : 'AI Image Generation & Editing'}
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-[#94A3B8]">
          {isBn
            ? 'আসল AI ছবি তৈরি ও এডিট করার জন্য পেইড Gemini ইমেজ মডেল (gemini-3.1-flash-lite-image) সক্রিয় করা প্রয়োজন। কোনো ভুয়া বা প্লেসহোল্ডার ছবি দেখানো হয় না। আপনি চাইলে পেইড API Key যুক্ত করলে এই ফিচারটি চালু করা যাবে।'
            : 'Real AI image generation and editing requires enabling the paid Gemini image model (gemini-3.1-flash-lite-image). No placeholder or simulated images are generated.'}
        </p>
      </section>
    </div>
  );
}
