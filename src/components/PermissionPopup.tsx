import { ShieldAlert, X } from 'lucide-react';
import type { AppLanguage, PermissionKey } from '../types';
import { PERMISSION_DEFINITIONS } from '../utils/i18n';

interface PermissionPopupProps {
  permissionKey: PermissionKey | null;
  language: AppLanguage;
  onAllow: () => void;
  onCancel: () => void;
}

export function PermissionPopup({
  permissionKey,
  language,
  onAllow,
  onCancel,
}: PermissionPopupProps) {
  if (!permissionKey) return null;
  const def = PERMISSION_DEFINITIONS[permissionKey];
  if (!def) return null;

  const isBn = language === 'bn';
  const isAndroidOnly = def.platform === 'android_only';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permission-popup-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#1E2D45] bg-[#0F1623] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#34D399]">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#94A3B8]">
                {isBn ? 'Smart Permission Manager' : 'Smart Permission Manager'}
              </p>
              <h2
                id="permission-popup-title"
                className="text-base font-semibold text-[#F8FAFC]"
              >
                {isBn ? def.titleBn : def.titleEn}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-[#1A2538] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            aria-label={isBn ? 'বন্ধ করুন' : 'Close dialog'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed">
          <div>
            <p className="text-xs font-medium text-[#64748B]">
              {isBn ? 'সংশ্লিষ্ট ফিচার' : 'Related feature'}
            </p>
            <p className="mt-1 text-[#F8FAFC]">
              {isBn ? def.featureBn : def.featureEn}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-[#64748B]">
              {isBn ? 'কেন এই অনুমতি প্রয়োজন' : 'Why this permission is needed'}
            </p>
            <p className="mt-1 text-[#CBD5E1]">
              {isBn ? def.reasonBn : def.reasonEn}
            </p>
          </div>

          <div className="border-t border-[#1E2D45] pt-3">
            <p className="text-xs font-medium text-[#64748B]">
              {isBn ? 'অনুমতি না দিলে বিকল্প' : 'Alternative if declined'}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              {isBn ? def.fallbackBn : def.fallbackEn}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-lg border border-[#1E2D45] bg-transparent px-5 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-[#1A2538] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            {isBn ? 'Cancel (বাতিল)' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="min-h-[44px] rounded-lg bg-[#10B981] px-5 py-2 text-sm font-semibold text-[#042F2E] transition-colors hover:bg-[#34D399] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1623] whitespace-nowrap shrink-0"
          >
            {isAndroidOnly
              ? isBn
                ? 'বিকল্প দেখুন'
                : 'View Alternative'
              : isBn
                ? 'Allow (অনুমতি দিন)'
                : 'Allow'}
          </button>
        </div>
      </div>
    </div>
  );
}
