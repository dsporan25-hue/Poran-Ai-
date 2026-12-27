import { FormEvent, useState } from 'react';
import { ExternalLink, Info, Loader2, UserSearch } from 'lucide-react';
import type { AppLanguage, PermissionKey, RiskReport } from '../../types';
import {
  buildReverseImageSearchLinks,
  validateFacebookProfileUrl,
} from '../../utils/phone';
import { ImageUploadField, type UploadedImageAsset } from '../ImageUploadField';
import { RiskReportView } from '../RiskReportView';

interface FacebookViewProps {
  language: AppLanguage;
  onRecordHistory: (entry: {
    kind: 'facebook';
    query: string;
    summary: string;
    riskLevel?: RiskReport['riskLevel'];
  }) => void;
  onRequestPermission: (
    key: PermissionKey,
    callbacks?: { onGranted?: () => void; onDenied?: () => void }
  ) => void;
  onOpenCamera: (callback: (asset: UploadedImageAsset) => void) => void;
}

export function FacebookView({
  language,
  onRecordHistory,
  onRequestPermission,
  onOpenCamera,
}: FacebookViewProps) {
  const isBn = language === 'bn';
  const [profileUrl, setProfileUrl] = useState('');
  const [profileName, setProfileName] = useState('');
  const [claimedIdentity, setClaimedIdentity] = useState('');
  const [behaviorNotes, setBehaviorNotes] = useState('');
  const [profilePicture, setProfilePicture] = useState<UploadedImageAsset | null>(null);
  const [screenshot, setScreenshot] = useState<UploadedImageAsset | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [report, setReport] = useState<RiskReport | null>(null);

  const reverseLinks = buildReverseImageSearchLinks();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setReport(null);

    if (profileUrl.trim()) {
      const check = validateFacebookProfileUrl(profileUrl);
      if (!check.valid) {
        setErrorMsg(
          isBn
            ? 'অনুগ্রহ করে একটি বৈধ Facebook প্রোফাইল লিংক দিন (যেমন: https://facebook.com/username)।'
            : 'Please enter a valid Facebook profile URL (e.g., https://facebook.com/username).'
        );
        return;
      }
    }

    if (
      !profileUrl.trim() &&
      !profileName.trim() &&
      !claimedIdentity.trim() &&
      !behaviorNotes.trim() &&
      !profilePicture &&
      !screenshot
    ) {
      setErrorMsg(
        isBn
          ? 'বিশ্লেষণের জন্য অন্তত Profile URL, নাম, আচরণের বিবরণ, ছবি বা Screenshot দিন।'
          : 'Provide at least a URL, name, behavior notes, photo, or screenshot to analyze.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/ai/facebook-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          profileUrl: profileUrl.trim(),
          profileName: profileName.trim(),
          claimedIdentity: claimedIdentity.trim(),
          behaviorNotes: behaviorNotes.trim(),
          profilePicture: profilePicture
            ? { mimeType: profilePicture.mimeType, data: profilePicture.base64 }
            : null,
          screenshot: screenshot
            ? { mimeType: screenshot.mimeType, data: screenshot.base64 }
            : null,
        }),
      });
      const data = (await res.json()) as { report?: RiskReport; error?: string };
      if (!res.ok || !data.report) {
        setErrorMsg(
          data.error ||
            (isBn ? 'বিশ্লেষণ সম্পন্ন করা যায়নি।' : 'Could not complete analysis.')
        );
        return;
      }
      setReport(data.report);
      onRecordHistory({
        kind: 'facebook',
        query: profileName.trim() || profileUrl.trim() || 'Facebook Screenshot Check',
        summary: data.report.summary.slice(0, 120),
        riskLevel: data.report.riskLevel,
      });
    } catch {
      setErrorMsg(
        isBn
          ? 'সার্ভারের সাথে সংযোগ করা যায়নি। ইন্টারনেট পরীক্ষা করুন।'
          : 'Unable to connect to the server. Check your internet connection.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {isBn ? 'Facebook ভুয়া পরিচয় বিশ্লেষণ' : 'Fake Facebook Identity Analysis'}
        </h1>
        <p className="text-sm text-[#94A3B8]">
          {isBn
            ? 'Profile URL, স্ক্রিনশট এবং প্রোফাইল ছবির দৃশ্যমান বৈশিষ্ট্য ও অসঙ্গতি পরীক্ষা করুন।'
            : 'Analyze visible characteristics, profile consistency, and behavior clues from URLs, screenshots, and photos.'}
        </p>
      </header>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6 space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="fb-url" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              {isBn ? 'Facebook Profile URL' : 'Facebook Profile URL'}
            </label>
            <input
              id="fb-url"
              type="text"
              value={profileUrl}
              onChange={(e) => setProfileUrl(e.target.value)}
              placeholder="https://www.facebook.com/username"
              className="min-h-[48px] w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="fb-name" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              {isBn ? 'প্রোফাইলের নাম' : 'Profile Name'}
            </label>
            <input
              id="fb-name"
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder={isBn ? 'যেমন: প্রোফাইলে দেখানো নাম' : 'Name shown on profile'}
              className="min-h-[48px] w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="fb-identity" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            {isBn ? 'ব্যক্তিটি নিজের সম্পর্কে কী পরিচয় দিয়েছেন' : 'Claimed identity or context'}
          </label>
          <input
            id="fb-identity"
            type="text"
            value={claimedIdentity}
            onChange={(e) => setClaimedIdentity(e.target.value)}
            placeholder={
              isBn
                ? 'যেমন: নিজেকে ব্যাংক কর্মকর্তা বা দূরসম্পর্কের আত্মীয় বলছে...'
                : 'e.g., Claims to be a bank officer or distant relative...'
            }
            className="min-h-[48px] w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="fb-behavior" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            {isBn ? 'সন্দেহজনক আচরণের বিবরণ' : 'Suspicious behavior notes'}
          </label>
          <textarea
            id="fb-behavior"
            rows={3}
            value={behaviorNotes}
            onChange={(e) => setBehaviorNotes(e.target.value)}
            placeholder={
              isBn
                ? 'টাকা চেয়েছে কি? দ্রুত ব্যক্তিগত তথ্য বা ছবি চেয়েছে? পুরোনো পোস্ট নেই?'
                : 'Did they ask for money, private info, or urgent transfers? Are posts newly created?'
            }
            className="w-full rounded-xl border border-[#1E2D45] bg-[#070B12] px-4 py-3 text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#10B981] focus:outline-none"
          />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <ImageUploadField
            label={isBn ? 'Profile Picture (ঐচ্ছিক)' : 'Profile Picture (optional)'}
            hint={
              isBn
                ? 'ছবির দৃশ্যমান বৈশিষ্ট্য (ক্রপ, ওয়াটারমার্ক, স্টক লুক) বিশ্লেষণ করা হবে।'
                : 'Inspects visible cues (cropping, watermarks, stock aesthetic).'
            }
            value={profilePicture}
            language={language}
            onChange={setProfilePicture}
            onRequestCamera={() =>
              onRequestPermission('camera', {
                onGranted: () => onOpenCamera(setProfilePicture),
              })
            }
          />
          <ImageUploadField
            label={isBn ? 'Profile / Chat Screenshot (ঐচ্ছিক)' : 'Profile / Chat Screenshot (optional)'}
            hint={
              isBn
                ? 'প্রোফাইল UI বা চ্যাট স্ক্রিনশট থেকে অসঙ্গতি খোঁজা হবে।'
                : 'Inspects visible profile details and conversation red flags.'
            }
            value={screenshot}
            language={language}
            onChange={setScreenshot}
            onRequestCamera={() =>
              onRequestPermission('camera', {
                onGranted: () => onOpenCamera(setScreenshot),
              })
            }
          />
        </div>

        {errorMsg && (
          <p className="text-sm text-[#F87171]" role="alert">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#10B981] px-6 py-2.5 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399] disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <UserSearch className="h-4 w-4" aria-hidden="true" />
            )}
            {loading
              ? isBn ? 'বিশ্লেষণ চলছে...' : 'Analyzing...'
              : isBn ? 'AI দিয়ে বিশ্লেষণ করুন' : 'Analyze with AI'}
          </button>
          <span className="text-xs text-[#64748B]">
            {isBn ? 'Facebook-এর ব্যক্তিগত ডেটাবেসে প্রবেশ করা হয় না।' : 'No access to private Facebook databases.'}
          </span>
        </div>
      </form>

      {report && <RiskReportView report={report} language={language} />}

      {/* Public Reverse Image Search Helpers */}
      <section className="rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 space-y-3">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              {isBn ? 'প্রকাশ্য Reverse Image Search (আইনসম্মত উৎস)' : 'Public Reverse Image Search'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
              {isBn
                ? 'ছবিটি ইন্টারনেটে অন্য কারো প্রকাশ্য ছবি থেকে নেওয়া কি না তা যাচাই করতে নিচের যেকোনো অফিসিয়াল টুলে ছবিটি আপলোড করুন। শুধু ছবি দেখে কারও প্রকৃত পরিচয় নিশ্চিত বলা যায় না।'
                : 'Upload the image directly to these official public tools to check if it appears elsewhere online. Visual analysis alone cannot confirm identity or account ownership.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 pt-1">
          {reverseLinks.map((link) => (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#1E2D45] bg-[#151F30] px-3.5 text-xs font-medium text-[#E2E8F0] hover:border-[#2F4361] hover:text-white"
            >
              {link.name}
              <ExternalLink className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
