import { useRef } from 'react';
import { Camera, Trash2, Upload } from 'lucide-react';
import type { AppLanguage } from '../types';

export interface UploadedImageAsset {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  dataUrl: string;
  base64: string;
  name: string;
}

interface ImageUploadFieldProps {
  label: string;
  hint: string;
  value: UploadedImageAsset | null;
  language: AppLanguage;
  onChange: (asset: UploadedImageAsset | null) => void;
  onRequestCamera?: () => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function ImageUploadField({
  label,
  hint,
  value,
  language,
  onChange,
  onRequestCamera,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isBn = language === 'bn';

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!ACCEPTED_TYPES.has(file.type)) {
      return;
    }
    if (file.size > MAX_BYTES) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.split(',')[1] ?? '';
      if (!base64) return;
      onChange({
        mimeType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
        dataUrl,
        base64,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-medium text-[#F8FAFC]">{label}</label>
        <span className="text-xs text-[#64748B]">PNG / JPG / WEBP · max 5 MB</span>
      </div>

      {value ? (
        <div className="flex items-center gap-4 rounded-xl border border-[#1E2D45] bg-[#151F30] p-3">
          <img
            src={value.dataUrl}
            alt={value.name}
            referrerPolicy="no-referrer"
            className="h-16 w-16 rounded-lg object-cover border border-[#1E2D45] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[#F8FAFC]">{value.name}</p>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              {isBn
                ? 'অনুমতিসহ শুধুমাত্র বিশ্লেষণের জন্য প্রস্তুত — স্থায়ীভাবে আপলোড হয় না'
                : 'Ready for stateless analysis — not permanently stored'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-[#1E2D45] hover:text-[#F87171]"
            aria-label={isBn ? `ছবি সরান: ${value.name}` : `Remove image ${value.name}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-[#2F4361] bg-[#0F1623] p-4">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#151F30] px-4 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:border-[#2F4361] hover:bg-[#1E2A3F] whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
            {isBn ? 'ছবি নির্বাচন করুন' : 'Upload image'}
          </button>

          {onRequestCamera && (
            <button
              type="button"
              onClick={onRequestCamera}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-transparent px-4 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-[#1A2538] hover:text-white whitespace-nowrap shrink-0"
            >
              <Camera className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
              {isBn ? 'ক্যামেরায় তুলুন' : 'Capture photo'}
            </button>
          )}

          <p className="w-full text-xs text-[#64748B]">{hint}</p>
        </div>
      )}
    </div>
  );
}
