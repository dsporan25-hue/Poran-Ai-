import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AIModelId,
  AppLanguage,
  AssistantRole,
  FemaleVoiceId,
  MemoryItem,
  PermissionKey,
  SupportedChatLanguage,
} from '../../types';
import { useVoicePlayer } from '../../hooks/useVoicePlayer';
import { formatMemoriesForPrompt, retrieveRelevantMemories } from '../../utils/memory';

interface VoiceViewProps {
  language: AppLanguage;
  model: AIModelId;
  role: AssistantRole;
  voice: FemaleVoiceId;
  voiceSpeed: number;
  speechLang: SupportedChatLanguage;
  enableMemoryInjection: boolean;
  memories: MemoryItem[];
  onChangeVoice: (voice: FemaleVoiceId) => void;
  onChangeSpeed: (speed: number) => void;
  onChangeSpeechLang: (lang: SupportedChatLanguage) => void;
  onRequestPermission: (
    key: PermissionKey,
    callbacks?: { onGranted?: () => void; onDenied?: () => void }
  ) => void;
}

interface VoiceTurn {
  id: string;
  speaker: 'user' | 'ai';
  text: string;
  at: string;
}

function pcmFloat32ToBase64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length / 2;
  const buffer = new ArrayBuffer(len * 4);
  const out = new Float32Array(buffer);
  for (let i = 0; i < len; i += 1) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    let sample = (hi << 8) | lo;
    if (sample >= 0x8000) sample -= 0x10000;
    out[i] = sample / 0x8000;
  }
  return out;
}

export function VoiceView({
  language,
  model,
  role,
  voice,
  voiceSpeed,
  speechLang,
  enableMemoryInjection,
  memories,
  onChangeVoice,
  onChangeSpeed,
  onChangeSpeechLang,
  onRequestPermission,
}: VoiceViewProps) {
  const isBn = language === 'bn';
  const [mode, setMode] = useState<'voice-chat' | 'live'>('voice-chat');

  // Voice Chat (Turn-based) state
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const player = useVoicePlayer({ language, voice, speed: voiceSpeed, speechLang });

  // Live Voice (Gemini Live WebSocket) state
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'active' | 'error'>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveInputText, setLiveInputText] = useState('');
  const [liveOutputText, setLiveOutputText] = useState('');
  const [liveLog, setLiveLog] = useState<VoiceTurn[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const stopOutputQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const endLiveSession = useCallback(() => {
    stopOutputQueue();
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => t.stop());
      liveStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    setLiveStatus('idle');
  }, [stopOutputQueue]);

  const stopVoiceChatRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      endLiveSession();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [endLiveSession]);

  const processUserVoiceText = async (transcript: string) => {
    const clean = transcript.trim();
    if (!clean) {
      setVoiceError(
        isBn ? 'কথা স্পষ্ট শোনা যায়নি। আবার চেষ্টা করুন।' : 'No speech detected. Please try again.'
      );
      return;
    }

    const userTurn: VoiceTurn = {
      id: `v_u_${Date.now()}`,
      speaker: 'user',
      text: clean,
      at: new Date().toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setProcessing(true);
    setVoiceError(null);

    try {
      const relevant = enableMemoryInjection
        ? formatMemoriesForPrompt(retrieveRelevantMemories(memories, clean, 6))
        : '';

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          language,
          model,
          assistantRole: role,
          voiceMode: true,
          memoriesText: relevant,
          history: turns.slice(-8).map((t) => ({
            role: t.speaker === 'user' ? 'user' : 'assistant',
            text: t.text,
          })),
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setVoiceError(
          data.error ||
            (isBn ? 'AI উত্তর দিতে পারেনি।' : 'Unable to generate AI voice response.')
        );
        return;
      }

      const aiTurn: VoiceTurn = {
        id: `v_a_${Date.now()}`,
        speaker: 'ai',
        text: data.reply,
        at: new Date().toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setTurns((prev) => [...prev, aiTurn]);
      await player.speak(aiTurn.id, aiTurn.text);
    } catch {
      setVoiceError(
        isBn
          ? 'সার্ভারের সাথে সংযোগ করা যায়নি।'
          : 'Unable to reach server. Please check connection.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const startVoiceChatRecording = () => {
    player.stop();
    setVoiceError(null);

    onRequestPermission('microphone', {
      onGranted: async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          streamRef.current = stream;
          const recorder = new MediaRecorder(stream);
          recorderRef.current = recorder;
          chunksRef.current = [];

          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) chunksRef.current.push(ev.data);
          };

          recorder.onstop = async () => {
            stream.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
            const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            if (blob.size < 300) {
              setVoiceError(isBn ? 'খুব ছোট রেকর্ডিং — আবার চেষ্টা করুন।' : 'Recording too short.');
              return;
            }
            setProcessing(true);
            try {
              const base64 = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = () => reject(new Error('Read failed'));
                reader.readAsDataURL(blob);
              });

              const tRes = await fetch('/api/ai/transcribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  audioBase64: base64,
                  mimeType: blob.type || 'audio/webm',
                  language,
                }),
              });
              const tData = (await tRes.json()) as { text?: string; error?: string };
              if (!tRes.ok) {
                setVoiceError(tData.error || (isBn ? 'ভয়েস টেক্সটে রূপান্তর ব্যর্থ।' : 'Transcription failed.'));
                setProcessing(false);
                return;
              }
              await processUserVoiceText(tData.text ?? '');
            } catch {
              setVoiceError(isBn ? 'অডিও প্রসেস করা যায়নি।' : 'Failed to process audio.');
              setProcessing(false);
            }
          };

          recorder.start();
          setRecording(true);
        } catch {
          setVoiceError(
            isBn
              ? 'মাইক্রোফোন চালু করা যায়নি। অনুমতি যাচাই করুন।'
              : 'Could not open microphone. Please check permission.'
          );
        }
      },
    });
  };

  const playLivePcmChunk = (base64: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    const samples = base64PcmToFloat32(base64);
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  };

  const startLiveSession = () => {
    player.stop();
    setLiveError(null);
    setLiveInputText('');
    setLiveOutputText('');

    onRequestPermission('microphone', {
      onGranted: async () => {
        setLiveStatus('connecting');
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          liveStreamRef.current = stream;

          const inputCtx = new AudioContext({ sampleRate: 16000 });
          const outputCtx = new AudioContext({ sampleRate: 24000 });
          inputCtxRef.current = inputCtx;
          outputCtxRef.current = outputCtx;
          nextStartTimeRef.current = outputCtx.currentTime;

          const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          const wsUrl = `${proto}//${window.location.host}/ws/live?lang=${language}&role=${role}&voice=${voice}`;
          const ws = new WebSocket(wsUrl);
          wsRef.current = ws;

          ws.onmessage = (event) => {
            try {
              const msg = JSON.parse(event.data) as {
                type: string;
                data?: string;
                text?: string;
                error?: string;
              };
              if (msg.type === 'ready') {
                setLiveStatus('active');
              } else if (msg.type === 'audio' && msg.data) {
                playLivePcmChunk(msg.data);
              } else if (msg.type === 'interrupted') {
                stopOutputQueue();
              } else if (msg.type === 'inputTranscript' && msg.text) {
                setLiveInputText((prev) => `${prev} ${msg.text}`.trim());
              } else if (msg.type === 'outputTranscript' && msg.text) {
                setLiveOutputText((prev) => `${prev} ${msg.text}`.trim());
              } else if (msg.type === 'turnComplete') {
                setLiveInputText((latestIn) => {
                  if (latestIn.trim()) {
                    setLiveLog((prev) => [
                      ...prev,
                      {
                        id: `live_u_${Date.now()}`,
                        speaker: 'user',
                        text: latestIn.trim(),
                        at: new Date().toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      },
                    ]);
                  }
                  return '';
                });
                setLiveOutputText((latestOut) => {
                  if (latestOut.trim()) {
                    setLiveLog((prev) => [
                      ...prev,
                      {
                        id: `live_a_${Date.now()}`,
                        speaker: 'ai',
                        text: latestOut.trim(),
                        at: new Date().toLocaleTimeString(isBn ? 'bn-BD' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      },
                    ]);
                  }
                  return '';
                });
              } else if (msg.type === 'error') {
                setLiveError(
                  msg.error ||
                    (isBn ? 'Live ভয়েস সেশন চালু করা যায়নি।' : 'Live voice session failed.')
                );
                setLiveStatus('error');
                endLiveSession();
              } else if (msg.type === 'closed') {
                endLiveSession();
              }
            } catch {
              // ignore bad frame
            }
          };

          ws.onerror = () => {
            setLiveError(
              isBn
                ? 'Live WebSocket সংযোগে সমস্যা হয়েছে।'
                : 'Could not connect to Live Voice WebSocket.'
            );
            setLiveStatus('error');
            endLiveSession();
          };

          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;
          source.connect(processor);
          processor.connect(inputCtx.destination);

          processor.onaudioprocess = (ev) => {
            if (wsRef.current?.readyState !== WebSocket.OPEN) return;
            const b64 = pcmFloat32ToBase64(ev.inputBuffer.getChannelData(0));
            wsRef.current.send(JSON.stringify({ type: 'audio', audio: b64 }));
          };
        } catch {
          setLiveError(
            isBn
              ? 'মাইক্রোফোন বা অডিও সেশন শুরু করা যায়নি।'
              : 'Could not start microphone or audio session.'
          );
          setLiveStatus('error');
          endLiveSession();
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            {isBn ? 'ভয়েস ও লাইভ কথোপকথন' : 'Voice & Live Conversation'}
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            {isBn
              ? 'নারী কণ্ঠে স্বাভাবিক বাংলা, ইংরেজি ও হিন্দি ভয়েস চ্যাট অথবা রিয়েল-টাইম Gemini Live কথোপকথন।'
              : 'Natural female AI voice chat (STT + TTS) or continuous real-time Gemini Live session.'}
          </p>
        </div>

        {/* Mode Switch */}
        <div className="flex rounded-xl border border-[#1E2D45] bg-[#0F1623] p-1">
          <button
            type="button"
            onClick={() => {
              endLiveSession();
              setMode('voice-chat');
            }}
            className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors ${
              mode === 'voice-chat'
                ? 'bg-[#10B981] text-[#042F2E]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {isBn ? 'ভয়েস চ্যাট' : 'Voice Chat'}
          </button>
          <button
            type="button"
            onClick={() => {
              stopVoiceChatRecording();
              player.stop();
              setMode('live');
            }}
            className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors ${
              mode === 'live'
                ? 'bg-[#10B981] text-[#042F2E]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {isBn ? 'লাইভ ভয়েস' : 'Live Voice'}
          </button>
        </div>
      </header>

      {/* Female Voice Controls */}
      <section className="grid gap-3 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="voice-select" className="block text-xs font-medium text-[#94A3B8]">
            {isBn ? 'নারী কণ্ঠ (Female Voice)' : 'Female Voice Persona'}
          </label>
          <select
            id="voice-select"
            value={voice}
            onChange={(e) => onChangeVoice(e.target.value as FemaleVoiceId)}
            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
          >
            <option value="Kore">Kore ({isBn ? 'নম্র ও স্পষ্ট' : 'Warm & Clear'})</option>
            <option value="Zephyr">Zephyr ({isBn ? 'প্রাণবন্ত ও স্বাভাবিক' : 'Bright & Natural'})</option>
          </select>
        </div>

        <div>
          <label htmlFor="speech-lang" className="block text-xs font-medium text-[#94A3B8]">
            {isBn ? 'কথোপকথনের ভাষা' : 'Voice Language'}
          </label>
          <select
            id="speech-lang"
            value={speechLang}
            onChange={(e) => onChangeSpeechLang(e.target.value as SupportedChatLanguage)}
            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-[#1E2D45] bg-[#070B12] px-3 text-sm text-[#F8FAFC]"
          >
            <option value="bn">বাংলা (Bengali)</option>
            <option value="en">English</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="auto">{isBn ? 'স্বয়ংক্রিয়' : 'Auto detect'}</option>
          </select>
        </div>

        <div>
          <label htmlFor="voice-speed" className="block text-xs font-medium text-[#94A3B8]">
            {isBn ? `বলার গতি: ${voiceSpeed.toFixed(2)}x` : `Speaking speed: ${voiceSpeed.toFixed(2)}x`}
          </label>
          <input
            id="voice-speed"
            type="range"
            min={0.75}
            max={1.5}
            step={0.05}
            value={voiceSpeed}
            onChange={(e) => onChangeSpeed(Number(e.target.value))}
            className="mt-3 w-full accent-[#10B981]"
          />
        </div>
      </section>

      {mode === 'voice-chat' ? (
        <section className="space-y-4 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6">
          <div className="flex flex-col items-center justify-center gap-4 py-4">
            <button
              type="button"
              disabled={processing}
              onClick={recording ? stopVoiceChatRecording : startVoiceChatRecording}
              className={`flex h-28 w-28 items-center justify-center rounded-full border-2 transition-all disabled:opacity-60 ${
                recording
                  ? 'border-[#F43F5E] bg-[#F43F5E]/20 text-[#FDA4AF] shadow-[0_0_32px_rgba(244,63,94,0.35)]'
                  : 'border-[#10B981] bg-[#10B981]/15 text-[#34D399] hover:bg-[#10B981]/25'
              }`}
              aria-label={recording ? (isBn ? 'রেকর্ডিং থামান ও পাঠান' : 'Stop and send') : (isBn ? 'কথা বলতে চাপুন' : 'Tap to speak')}
            >
              {processing ? (
                <Loader2 className="h-10 w-10 animate-spin" />
              ) : recording ? (
                <Square className="h-9 w-9" />
              ) : (
                <Mic className="h-10 w-10" />
              )}
            </button>
            <div className="text-center space-y-1">
              <p className="text-sm font-semibold text-[#F8FAFC]">
                {processing
                  ? isBn
                    ? 'শোনা ও উত্তর তৈরি হচ্ছে...'
                    : 'Transcribing & thinking...'
                  : recording
                    ? isBn
                      ? 'মাইক্রোফোন চালু — থামাতে ও পাঠাতে আবার চাপুন'
                      : 'Microphone active — tap again to stop & send'
                    : isBn
                      ? 'কথা বলতে মাইক্রোফোন বাটনে চাপুন'
                      : 'Tap the microphone to start speaking'}
              </p>
              {player.speakingId && (
                <button
                  type="button"
                  onClick={player.stop}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-3 text-xs font-medium text-[#FCA5A5]"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  {isBn ? 'কথা থামান (Interrupt)' : 'Stop speaking'}
                </button>
              )}
            </div>
          </div>

          {voiceError && (
            <div role="alert" className="rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-3 text-xs text-[#FCA5A5]">
              {voiceError}
            </div>
          )}

          {turns.length > 0 && (
            <div className="space-y-3 border-t border-[#1E2D45] pt-4 max-h-[340px] overflow-y-auto scrollbar-subtle">
              {turns.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex ${turn.speaker === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      turn.speaker === 'user'
                        ? 'bg-[#10B981] text-[#042F2E] font-medium'
                        : 'border border-[#1E2D45] bg-[#151F30] text-[#E2E8F0]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{turn.text}</p>
                    <div className="mt-2 flex items-center justify-between gap-3 text-[11px] opacity-80">
                      <span className="font-mono">{turn.at}</span>
                      {turn.speaker === 'ai' && (
                        <button
                          type="button"
                          onClick={() => player.speak(turn.id, turn.text)}
                          className="inline-flex items-center gap-1 font-medium hover:underline"
                        >
                          {player.speakingId === turn.id ? (
                            <>
                              <VolumeX className="h-3.5 w-3.5" />
                              {isBn ? 'থামান' : 'Stop'}
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              {isBn ? 'শুনুন' : 'Replay'}
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-5 rounded-2xl border border-[#1E2D45] bg-[#0F1623] p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2D45] pb-4">
            <div className="flex items-center gap-2.5">
              <Radio
                className={`h-5 w-5 ${
                  liveStatus === 'active'
                    ? 'text-[#F43F5E] animate-pulse'
                    : liveStatus === 'connecting'
                      ? 'text-[#FBBF24]'
                      : 'text-[#64748B]'
                }`}
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  {isBn ? 'Gemini Live রিয়েল-টাইম ভয়েস' : 'Gemini Live Real-Time Session'}
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  {liveStatus === 'active'
                    ? isBn
                      ? 'মাইক্রোফোন সক্রিয় — স্বাভাবিকভাবে কথা বলুন, যেকোনো সময় থামাতে পারবেন।'
                      : 'Microphone active — speak naturally; interrupt anytime.'
                    : liveStatus === 'connecting'
                      ? isBn
                        ? 'সংযোগ স্থাপন হচ্ছে...'
                        : 'Connecting to Live Voice...'
                      : isBn
                        ? 'চালু করলে স্পষ্টভাবে মাইক্রোফোন স্ট্যাটাস দেখাবে; কোনো গোপন রেকর্ডিং হয় না।'
                        : 'Explicit active microphone indicator; never records silently.'}
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-semibold ${
                liveStatus === 'active'
                  ? 'text-[#FDA4AF]'
                  : liveStatus === 'connecting'
                    ? 'text-[#FBBF24]'
                    : 'text-[#94A3B8]'
              }`}
            >
              {liveStatus === 'active'
                ? isBn ? 'MIC LIVE' : 'MIC LIVE'
                : liveStatus === 'connecting'
                  ? isBn ? 'সংযোগ চলছে' : 'CONNECTING'
                  : isBn ? 'বন্ধ' : 'OFFLINE'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 py-4">
            {liveStatus === 'active' || liveStatus === 'connecting' ? (
              <>
                <button
                  type="button"
                  onClick={stopOutputQueue}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#2F4361] bg-[#151F30] px-5 text-sm font-medium text-[#F8FAFC] hover:bg-[#1E2A3F]"
                >
                  <MicOff className="h-4 w-4 text-[#FBBF24]" />
                  {isBn ? 'AI থামান' : 'Interrupt AI'}
                </button>
                <button
                  type="button"
                  onClick={endLiveSession}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#DC2626] px-6 text-sm font-semibold text-white hover:bg-[#B91C1C]"
                >
                  <PhoneOff className="h-4 w-4" />
                  {isBn ? 'সেশন শেষ করুন' : 'End Session'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={startLiveSession}
                className="inline-flex min-h-[52px] items-center gap-2.5 rounded-xl bg-[#10B981] px-7 text-sm font-semibold text-[#042F2E] hover:bg-[#34D399]"
              >
                <Mic className="h-5 w-5" />
                {isBn ? 'লাইভ কথোপকথন শুরু করুন' : 'Start Live Conversation'}
              </button>
            )}
          </div>

          {(liveInputText || liveOutputText) && (
            <div className="space-y-2 rounded-xl border border-[#1E2D45] bg-[#070B12] p-4 text-xs">
              {liveInputText && (
                <p className="text-[#CBD5E1]">
                  <span className="font-semibold text-[#34D399]">{isBn ? 'আপনি: ' : 'You: '}</span>
                  {liveInputText}
                </p>
              )}
              {liveOutputText && (
                <p className="text-[#F8FAFC]">
                  <span className="font-semibold text-[#94A3B8]">PORAN AI: </span>
                  {liveOutputText}
                </p>
              )}
            </div>
          )}

          {liveError && (
            <div role="alert" className="rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-3 text-xs text-[#FCA5A5]">
              {liveError}
            </div>
          )}

          {liveLog.length > 0 && (
            <div className="space-y-2.5 border-t border-[#1E2D45] pt-4 max-h-[260px] overflow-y-auto scrollbar-subtle">
              {liveLog.map((t) => (
                <div
                  key={t.id}
                  className="rounded-lg border border-[#1E2D45] bg-[#151F30] px-3.5 py-2.5 text-xs text-[#E2E8F0]"
                >
                  <span className={`font-semibold ${t.speaker === 'user' ? 'text-[#34D399]' : 'text-[#94A3B8]'}`}>
                    {t.speaker === 'user' ? (isBn ? 'আপনি' : 'You') : 'PORAN AI'}
                  </span>{' '}
                  <span className="font-mono text-[10px] text-[#64748B]">{t.at}</span>
                  <p className="mt-1 whitespace-pre-wrap">{t.text}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
