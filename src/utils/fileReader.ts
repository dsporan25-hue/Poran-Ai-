import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import type { PreparedAttachment } from '../types';
import { createId } from './storage';

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024;
const MAX_EXTRACTED_TEXT_CHARS = 28_000;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function compressImageToBase64(
  file: File,
  maxDimension = 1600,
  quality = 0.84
): Promise<{ dataBase64: string; mimeType: string; previewDataUrl: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const clean = dataUrl.split(',')[1] ?? '';
    return { dataBase64: clean, mimeType: file.type || 'image/jpeg', previewDataUrl: dataUrl };
  }
  ctx.drawImage(img, 0, 0, width, height);
  const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const outDataUrl = canvas.toDataURL(outMime, quality);
  return {
    dataBase64: outDataUrl.split(',')[1] ?? '',
    mimeType: outMime,
    previewDataUrl: outDataUrl,
  };
}

export const SUPPORTED_FILE_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.pdf,.txt,.csv,.docx,.xls,.xlsx,.json,.md,.log';

export async function prepareFileAttachment(
  file: File,
  isBn: boolean
): Promise<PreparedAttachment> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      isBn
        ? `${file.name} ফাইলটি অনেক বড় (সর্বোচ্চ ৮ MB)।`
        : `${file.name} exceeds the 8 MB upload limit.`
    );
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const mime = (file.type || '').toLowerCase();

  // Images
  if (
    mime.startsWith('image/') &&
    ['image/png', 'image/jpeg', 'image/webp'].includes(mime)
  ) {
    const compressed = await compressImageToBase64(file);
    return {
      id: createId('att'),
      name: file.name,
      mimeType: compressed.mimeType,
      sizeBytes: file.size,
      kind: 'image',
      dataBase64: compressed.dataBase64,
      previewDataUrl: compressed.previewDataUrl,
    };
  }
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
    const compressed = await compressImageToBase64(file);
    return {
      id: createId('att'),
      name: file.name,
      mimeType: compressed.mimeType,
      sizeBytes: file.size,
      kind: 'image',
      dataBase64: compressed.dataBase64,
      previewDataUrl: compressed.previewDataUrl,
    };
  }

  // PDF (sent natively as Gemini document block)
  if (ext === 'pdf' || mime === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    return {
      id: createId('att'),
      name: file.name,
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      kind: 'pdf',
      dataBase64: arrayBufferToBase64(buffer),
    };
  }

  // Legacy binary .doc notice
  if (ext === 'doc') {
    throw new Error(
      isBn
        ? 'পুরোনো .doc ফরম্যাট সরাসরি ব্রাউজারে পড়া যায় না। অনুগ্রহ করে .docx বা .pdf হিসেবে সেভ করে আপলোড করুন।'
        : 'Legacy binary .doc files cannot be parsed in-browser. Please save as .docx or .pdf and upload again.'
    );
  }

  // DOCX
  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const buffer = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer: buffer });
    const text = (res.value || '').trim().slice(0, MAX_EXTRACTED_TEXT_CHARS);
    if (!text) {
      throw new Error(
        isBn
          ? `${file.name} ফাইল থেকে কোনো লেখা পাওয়া যায়নি।`
          : `No readable text found inside ${file.name}.`
      );
    }
    return {
      id: createId('att'),
      name: file.name,
      mimeType: 'text/plain',
      sizeBytes: file.size,
      kind: 'text',
      extractedText: text,
    };
  }

  // XLS / XLSX
  if (ext === 'xls' || ext === 'xlsx') {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const chunks: string[] = [];
    for (const sheetName of workbook.SheetNames.slice(0, 5)) {
      const sheet = workbook.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      if (csv.trim()) {
        chunks.push(`--- Sheet: ${sheetName} ---\n${csv.trim()}`);
      }
    }
    const text = chunks.join('\n\n').slice(0, MAX_EXTRACTED_TEXT_CHARS);
    if (!text) {
      throw new Error(
        isBn
          ? `${file.name} স্প্রেডশিটে কোনো ডেটা পাওয়া যায়নি।`
          : `No readable rows found inside ${file.name}.`
      );
    }
    return {
      id: createId('att'),
      name: file.name,
      mimeType: 'text/csv',
      sizeBytes: file.size,
      kind: 'text',
      extractedText: text,
    };
  }

  // Plain text / CSV / JSON / MD / code
  if (
    ['txt', 'csv', 'json', 'md', 'log', 'js', 'ts', 'tsx', 'jsx', 'py', 'kt', 'java', 'html', 'css', 'xml', 'yml', 'yaml', 'gradle'].includes(ext) ||
    mime.startsWith('text/')
  ) {
    const text = (await file.text()).slice(0, MAX_EXTRACTED_TEXT_CHARS);
    return {
      id: createId('att'),
      name: file.name,
      mimeType: ext === 'csv' ? 'text/csv' : 'text/plain',
      sizeBytes: file.size,
      kind: 'text',
      extractedText: text,
    };
  }

  throw new Error(
    isBn
      ? `অসমর্থিত ফাইল টাইপ (${file.name})। সমর্থিত: JPG, PNG, WEBP, PDF, DOCX, XLS, XLSX, TXT, CSV`
      : `Unsupported file type (${file.name}). Supported: JPG, PNG, WEBP, PDF, DOCX, XLS, XLSX, TXT, CSV.`
  );
}
