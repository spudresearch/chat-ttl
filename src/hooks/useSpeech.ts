import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { KokoroTTS } from 'kokoro-js';
import { env, Tensor, RawAudio } from '@huggingface/transformers';
import { phonemize } from 'phonemizer';
import { getKokoroVoiceOption } from '../constants/kokoroVoices';

// Ensure Hugging Face Transformers caches downloaded ONNX models in CacheStorage
env.useBrowserCache = true;

export type TtsStatus = 'idle' | 'loading-model' | 'ready' | 'generating' | 'error';
export type TtsDevice = 'webgpu' | 'wasm';

export interface VoiceMixEntry {
  id: string;
  voice: string;
  percentage: number;
}

export interface UseSpeechResult {
  isSpeaking: boolean;
  isMuted: boolean;
  ttsStatus: TtsStatus;
  ttsDevice: TtsDevice | null;
  preferredDevice: TtsDevice;
  ttsError: string | null;
  voiceMix: VoiceMixEntry[];
  speechPulseRef: React.MutableRefObject<number>;
  speak: (text: string) => Promise<void>;
  stop: () => void;
  toggleMute: () => void;
  toggleDevice: () => void;
  setVoiceMix: Dispatch<SetStateAction<VoiceMixEntry[]>>;
}

const KOKORO_MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const VOICE_BASE_URL =
  'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices';

const DEFAULT_VOICE_MIX: VoiceMixEntry[] = [
  { id: 'voice-1', voice: 'af_heart', percentage: 75 },
  { id: 'voice-2', voice: 'jf_alpha', percentage: 25 },
];

const kokoroPromises = new Map<TtsDevice, Promise<{ tts: KokoroTTS; device: TtsDevice }>>();
const voiceCache = new Map<string, Float32Array>();

async function canUseWebGpu(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) return false;
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    const adapter = await gpu?.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

function getKokoroInstance(
  preferredDevice: TtsDevice = 'webgpu'
): Promise<{ tts: KokoroTTS; device: TtsDevice }> {
  const existing = kokoroPromises.get(preferredDevice);
  if (existing) return existing;

  const promise = (async () => {
    if (preferredDevice === 'webgpu' && (await canUseWebGpu())) {
      try {
        // WebGPU requires fp32 (fp16 causes audio distortion in Kokoro's vocoder, and q8 is unsupported on WebGPU)
        const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, {
          dtype: 'fp32',
          device: 'webgpu',
        });
        return { tts, device: 'webgpu' as const };
      } catch (err) {
        console.warn('Kokoro WebGPU failed, falling back to WASM:', err);
      }
    }

    const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL_ID, {
      dtype: 'q8',
      device: 'wasm',
    });
    return { tts, device: 'wasm' as const };
  })().catch((err) => {
    kokoroPromises.delete(preferredDevice);
    throw err;
  });

  kokoroPromises.set(preferredDevice, promise);
  return promise;
}

async function loadVoiceEmbedding(voiceName: string): Promise<Float32Array> {
  const cached = voiceCache.get(voiceName);
  if (cached) return cached;

  const url = `${VOICE_BASE_URL}/${voiceName}.bin`;
  let buffer: ArrayBuffer | null = null;

  try {
    const cache = await caches.open('kokoro-voices');
    const match = await cache.match(url);
    if (match) {
      buffer = await match.arrayBuffer();
    } else {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch voice embedding: ${voiceName}`);
      buffer = await res.arrayBuffer();
      await cache.put(url, new Response(buffer, { headers: res.headers })).catch(() => {});
    }
  } catch {
    if (!buffer) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch voice embedding: ${voiceName}`);
      buffer = await res.arrayBuffer();
    }
  }

  const tensorData = new Float32Array(buffer);
  voiceCache.set(voiceName, tensorData);
  return tensorData;
}

async function generateBlendedSpeech(
  tts: KokoroTTS,
  text: string,
  voiceMix: VoiceMixEntry[],
  speed = 1.0
): Promise<RawAudio> {
  const nonZero = voiceMix.filter((entry) => entry.percentage > 0);
  const activeEntries =
    nonZero.length > 0
      ? nonZero
      : [{ id: 'fallback', voice: voiceMix[0]?.voice ?? 'af_heart', percentage: 100 }];

  const totalPct = activeEntries.reduce((sum, entry) => sum + entry.percentage, 0);
  const dominant = activeEntries.reduce((best, curr) =>
    curr.percentage > best.percentage ? curr : best
  );
  const phonemizerLang = getKokoroVoiceOption(dominant.voice)?.phonemizerLang ?? 'en-us';

  const embeddings = await Promise.all(
    activeEntries.map((entry) => loadVoiceEmbedding(entry.voice))
  );

  const rawPhonemes = (await phonemize(text, phonemizerLang)).join(' ');
  const phonemes = rawPhonemes
    .replace(/r/g, 'ɹ')
    .replace(/x/g, 'k')
    .replace(/ɬ/g, 'l')
    .trim();

  const { input_ids } = tts.tokenizer(phonemes, { truncation: true });
  const tokenLen = input_ids.dims.at(-1) ?? 2;
  const offset = 256 * Math.min(Math.max(tokenLen - 2, 0), 509);

  const blended = new Float32Array(256);
  for (let k = 0; k < activeEntries.length; k++) {
    const weight = activeEntries[k].percentage / totalPct;
    const emb = embeddings[k];
    for (let i = 0; i < 256; i++) {
      blended[i] += weight * emb[offset + i];
    }
  }

  const { waveform } = await tts.model({
    input_ids,
    style: new Tensor('float32', blended, [1, 256]),
    speed: new Tensor('float32', [speed], [1]),
  });

  return new RawAudio(waveform.data as Float32Array, 24000);
}

/**
 * Web Kokoro TTS hook (`kokoro-js`) running client-side via ONNX/WASM.
 * Supports blending any set of Kokoro voice style embeddings with custom percentages
 * and drives `speechPulseRef` from real-time audio amplitude for VRM lip-sync.
 */
export function useSpeech(): UseSpeechResult {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [ttsStatus, setTtsStatus] = useState<TtsStatus>('loading-model');
  const [ttsDevice, setTtsDevice] = useState<TtsDevice | null>(null);
  const [preferredDevice, setPreferredDevice] = useState<TtsDevice>('webgpu');
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [voiceMix, setVoiceMix] = useState<VoiceMixEntry[]>(DEFAULT_VOICE_MIX);

  const speechPulseRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const speakRequestIdRef = useRef(0);

  const selectedVoiceIdsKey = Array.from(new Set(voiceMix.map((v) => v.voice))).sort().join(',');

  // Preload Kokoro model and selected voice embeddings whenever device or selected voices change
  useEffect(() => {
    let cancelled = false;
    const voiceIds = selectedVoiceIdsKey ? selectedVoiceIdsKey.split(',') : ['af_heart'];
    Promise.all([
      getKokoroInstance(preferredDevice),
      ...voiceIds.map((voiceId) => loadVoiceEmbedding(voiceId)),
    ])
      .then(([{ device }]) => {
        if (!cancelled) {
          setTtsDevice(device);
          setTtsStatus('ready');
          setTtsError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTtsStatus('error');
          setTtsError(err instanceof Error ? err.message : 'Failed to load Kokoro TTS');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [preferredDevice, selectedVoiceIdsKey]);

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    speechPulseRef.current = 0;
  }, []);

  const stop = useCallback(() => {
    speakRequestIdRef.current += 1;
    stopMeter();
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // Ignore if already stopped
      }
      sourceRef.current = null;
    }
    setIsSpeaking(false);
  }, [stopMeter]);

  const speak = useCallback(
    async (text: string) => {
      stop();
      if (!text.trim() || isMuted) return;

      const requestId = ++speakRequestIdRef.current;

      try {
        setTtsStatus((prev) => (prev === 'loading-model' ? 'loading-model' : 'generating'));
        const { tts, device } = await getKokoroInstance(preferredDevice);
        if (requestId !== speakRequestIdRef.current) return;

        setTtsDevice(device);
        setTtsStatus('generating');
        const ttsStartMs = performance.now();
        const rawAudio = await generateBlendedSpeech(tts, text, voiceMix);
        const ttsElapsedMs = performance.now() - ttsStartMs;
        if (requestId !== speakRequestIdRef.current) return;

        const audioDurationSec = rawAudio.audio.length / rawAudio.sampling_rate;
        console.log(
          `[Kokoro TTS] Generated ${audioDurationSec.toFixed(2)}s audio in ${ttsElapsedMs.toFixed(0)}ms (${device})`
        );

        setTtsStatus('ready');

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const audioCtx = audioCtxRef.current;
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }

        const audioBuffer = audioCtx.createBuffer(
          1,
          rawAudio.audio.length,
          rawAudio.sampling_rate
        );
        audioBuffer.copyToChannel(new Float32Array(rawAudio.audio), 0);

        const source = audioCtx.createBufferSource();
        source.buffer = audioBuffer;

        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        source.connect(analyser);
        analyser.connect(audioCtx.destination);
        sourceRef.current = source;

        const updateAmplitude = () => {
          if (requestId !== speakRequestIdRef.current) return;
          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const normalized = (dataArray[i] - 128) / 128;
            sumSquares += normalized * normalized;
          }
          const rms = Math.sqrt(sumSquares / dataArray.length);
          speechPulseRef.current = Math.min(1, rms * 4.5);
          rafRef.current = requestAnimationFrame(updateAmplitude);
        };

        source.onended = () => {
          if (requestId !== speakRequestIdRef.current) return;
          stopMeter();
          sourceRef.current = null;
          setIsSpeaking(false);
        };

        setIsSpeaking(true);
        source.start(0);
        rafRef.current = requestAnimationFrame(updateAmplitude);
      } catch (err: unknown) {
        if (requestId !== speakRequestIdRef.current) return;
        stopMeter();
        setIsSpeaking(false);
        setTtsStatus('error');
        setTtsError(err instanceof Error ? err.message : 'Kokoro TTS failed');
      }
    },
    [voiceMix, isMuted, preferredDevice, stop, stopMeter]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        stop();
      }
      return next;
    });
  }, [stop]);

  const toggleDevice = useCallback(() => {
    stop();
    setTtsStatus('loading-model');
    setPreferredDevice((prev) => (prev === 'webgpu' ? 'wasm' : 'webgpu'));
  }, [stop]);

  useEffect(() => {
    return () => {
      stop();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stop]);

  return {
    isSpeaking,
    isMuted,
    ttsStatus,
    ttsDevice,
    preferredDevice,
    ttsError,
    voiceMix,
    speechPulseRef,
    speak,
    stop,
    toggleMute,
    toggleDevice,
    setVoiceMix,
  };
}
