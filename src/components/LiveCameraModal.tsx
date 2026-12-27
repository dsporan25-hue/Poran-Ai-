import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import type { AppLanguage } from '../types';
import type { UploadedImageAsset } from './ImageUploadField';

interface LiveCameraModalProps {
  open: boolean;
  language: AppLanguage;
  onCapture: (asset: UploadedImageAsset) => void;
  onClose: () => void;
}

export function LiveCameraModal({
  open,
  language,
  onCapture,
  onClose,
}: LiveCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isBn = language === 'bn';

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(null);

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (active) {
          setError(
            isBn
              ? 'ক্যামেরা চালু করা যায়নি। অনুগ্রহ করে গ্যালারি থেকে ছবি আপলোড করুন।'
              : 'Could not start camera. Please upload an image from your device.'
          );
        }
      });

    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, isBn]);

  if (!open) return null;

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    const maxW = 1280;
    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const base64 = dataUrl.split(',')[1] ?? '';
    if (!base64) return;
    onCapture({
      mimeType: 'image/jpeg',
      dataUrl,
      base64,
      name: `capture_${Date.now()}.jpg`,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'ক্যামেরা স্ক্যান' : 'Camera scan'}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-[#1E2D45] bg-[#0F1623]">
        <div className="flex items-center justify-between border-b border-[#1E2D45] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            {isBn ? 'ক্যামেরা দিয়ে ছবি তুলুন' : 'Capture photo'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#1A2538] hover:text-white"
            aria-label={isBn ? 'ক্যামেরা বন্ধ করুন' : 'Close camera'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-black">
          {error ? (
            <p className="p-8 text-center text-sm text-[#94A3B8]">{error}</p>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="aspect-[4/3] w-full object-cover"
            />
          )}
        </div>

        <div className="flex items-center justify-end gap-3 p-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-[#1E2D45] px-4 py-2 text-sm text-[#CBD5E1] hover:bg-[#1A2538]"
          >
            {isBn ? 'বাতিল' : 'Cancel'}
          </button>
          {!error && (
            <button
              type="button"
              onClick={handleCapture}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#10B981] px-5 py-2 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399]"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {isBn ? 'ছবি তুলুন' : 'Capture'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
