import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppLanguage, FemaleVoiceId, SupportedChatLanguage } from '../types';

interface UseVoicePlayerOptions {
  language: AppLanguage;
  voice: FemaleVoiceId;
  speed: number;
  speechLang: SupportedChatLanguage;
}

export function useVoicePlayer({
  language,
  voice,
  speed,
  speechLang,
}: UseVoicePlayerOptions) {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [voiceSource, setVoiceSource] = useState<'gemini' | 'browser' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
    setLoadingId(null);
    setVoiceSource(null);
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = Math.min(1.75, Math.max(0.65, speed));
    }
  }, [speed]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const speakWithBrowserFallback = useCallback(
    (id: string, text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setError(
          language === 'bn'
            ? 'এই ডিভাইসে ভয়েস প্লেব্যাক সমর্থিত নয়।'
            : 'Speech playback is not supported on this device.'
        );
        return;
      }
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/```[\s\S]*?```/g, ' ').replace(/[*_#`>]/g, '').slice(0, 1200);
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang =
        speechLang === 'hi'
          ? 'hi-IN'
          : speechLang === 'en'
            ? 'en-US'
            : language === 'bn'
              ? 'bn-BD'
              : 'en-US';
      utterance.rate = Math.min(1.75, Math.max(0.65, speed));
      utterance.pitch = 1.05;

      const voices = window.speechSynthesis.getVoices();
      const targetPrefix = utterance.lang.split('-')[0];
      const femaleHint = /female|woman|zira|samantha|kore|zephyr|heera|kalpana|priya|tanisha/i;
      const preferred =
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix) && femaleHint.test(v.name)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix)) ||
        voices.find((v) => femaleHint.test(v.name));
      if (preferred) utterance.voice = preferred;

      utterance.onstart = () => {
        setSpeakingId(id);
        setVoiceSource('browser');
      };
      utterance.onend = () => {
        setSpeakingId(null);
        setVoiceSource(null);
      };
      utterance.onerror = () => {
        setSpeakingId(null);
        setVoiceSource(null);
      };
      window.speechSynthesis.speak(utterance);
    },
    [language, speed, speechLang]
  );

  const speak = useCallback(
    async (id: string, text: string) => {
      if (speakingId === id || loadingId === id) {
        stop();
        return;
      }
      stop();
      setError(null);
      setLoadingId(id);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voice,
            language,
            speechLang,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error('TTS unavailable');
        }
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (!data.audioBase64) {
          throw new Error('Missing audio payload');
        }

        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;

        const audio = new Audio(url);
        audio.playbackRate = Math.min(1.75, Math.max(0.65, speed));
        audioRef.current = audio;

        audio.onended = () => {
          setSpeakingId(null);
          setVoiceSource(null);
          if (blobUrlRef.current) {
            URL.revokeObjectURL(blobUrlRef.current);
            blobUrlRef.current = null;
          }
        };
        audio.onerror = () => {
          setSpeakingId(null);
          setVoiceSource(null);
          speakWithBrowserFallback(id, text);
        };

        setLoadingId(null);
        setSpeakingId(id);
        setVoiceSource('gemini');
        await audio.play();
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          setLoadingId(null);
          return;
        }
        setLoadingId(null);
        speakWithBrowserFallback(id, text);
      }
    },
    [language, loadingId, speakWithBrowserFallback, speakingId, speechLang, speed, stop, voice]
  );

  return {
    speakingId,
    loadingId,
    voiceSource,
    error,
    speak,
    stop,
  };
}
