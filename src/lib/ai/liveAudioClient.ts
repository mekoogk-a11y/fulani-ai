import type {
  AssistantTargetLanguage,
  VerifiedLexemeRecord,
} from './languageEngine';
import type { TtsVoiceName } from './speechAdapters';
import type { ValidatedTrainedLexeme } from '../validation/voiceValidation';

export function pcmFloat32ToInt16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const slice = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64Int16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLen = binary.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const s = view.getInt16(i * 2, true);
    float32[i] = s / 32768;
  }
  return float32;
}

export interface LiveVoiceStartOptions {
  dialectId: string;
  targetLanguage: AssistantTargetLanguage;
  voiceName: TtsVoiceName;
  trainedLexemes: VerifiedLexemeRecord[];
  lexiconEntries: VerifiedLexemeRecord[];
}

export interface LiveVoiceCallbacks {
  onStatus?: (status: 'connecting' | 'connected' | 'closed' | 'error', detail?: string) => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onInterrupted?: () => void;
  onMatchedEntries?: (entries: VerifiedLexemeRecord[]) => void;
  onProposedTrainedWord?: (word: ValidatedTrainedLexeme) => void;
  onAnalyser?: (analyser: AnalyserNode | null) => void;
  onSpeakingChange?: (speaking: boolean) => void;
}

export class LiveVoiceBridgeClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private silentGainNode: GainNode | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private stopped = false;
  private callbacks: LiveVoiceCallbacks;

  constructor(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  async start(options: LiveVoiceStartOptions): Promise<void> {
    this.stopped = false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Offline detected. Reconnect to start Gemini Live Voice.');
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      throw new Error('Microphone recording is not supported in this browser.');
    }

    this.callbacks.onStatus?.('connecting');

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.mediaStream = stream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    const inputCtx = new AudioCtx({ sampleRate: 16000 });
    const outputCtx = new AudioCtx({ sampleRate: 24000 });
    await inputCtx.resume();
    await outputCtx.resume();
    this.inputCtx = inputCtx;
    this.outputCtx = outputCtx;

    const source = inputCtx.createMediaStreamSource(stream);
    const analyser = inputCtx.createAnalyser();
    analyser.fftSize = 256;
    const processor = inputCtx.createScriptProcessor(4096, 1, 1);
    const silentGain = inputCtx.createGain();
    silentGain.gain.value = 0;

    source.connect(analyser);
    analyser.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(inputCtx.destination);

    this.sourceNode = source;
    this.processorNode = processor;
    this.silentGainNode = silentGain;
    this.callbacks.onAnalyser?.(analyser);

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const params = new URLSearchParams({
      dialectId: options.dialectId,
      targetLanguage: options.targetLanguage,
      voiceName: options.voiceName,
      hasTrainedInit: '1',
    });
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/gemini-live?${params.toString()}`);
    this.ws = ws;

    ws.onopen = () => {
      if (this.stopped) return;
      ws.send(
        JSON.stringify({
          type: 'update_lexicon',
          trainedLexemes: options.trainedLexemes.slice(0, 40),
          lexiconEntries: options.lexiconEntries.slice(0, 30),
          announce: false,
        })
      );
    };

    processor.onaudioprocess = (event) => {
      if (this.stopped || ws.readyState !== WebSocket.OPEN) return;
      const pcmBase64 = pcmFloat32ToInt16Base64(event.inputBuffer.getChannelData(0));
      ws.send(JSON.stringify({ type: 'audio', data: pcmBase64 }));
    };

    ws.onmessage = (event) => {
      if (this.stopped) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'ready') {
        this.callbacks.onStatus?.('connected');
      } else if (msg.type === 'input_transcript' && typeof msg.text === 'string') {
        this.callbacks.onInputTranscript?.(msg.text);
      } else if (msg.type === 'output_transcript' && typeof msg.text === 'string') {
        this.callbacks.onOutputTranscript?.(msg.text);
      } else if (msg.type === 'audio' && typeof msg.data === 'string') {
        this.schedulePcm24kChunk(msg.data);
      } else if (msg.type === 'interrupted') {
        this.clearAudioQueue();
        this.callbacks.onInterrupted?.();
      } else if (msg.type === 'turn_complete') {
        this.callbacks.onTurnComplete?.();
      } else if (msg.type === 'matched_entries' && Array.isArray(msg.entries)) {
        this.callbacks.onMatchedEntries?.(msg.entries as VerifiedLexemeRecord[]);
      } else if (msg.type === 'proposed_trained_word' && msg.word) {
        this.callbacks.onProposedTrainedWord?.(msg.word as ValidatedTrainedLexeme);
      } else if (msg.type === 'error') {
        const detail = typeof msg.message === 'string' ? msg.message : 'Live session error.';
        this.callbacks.onStatus?.('error', detail);
      } else if (msg.type === 'closed') {
        this.callbacks.onStatus?.('closed');
      }
    };

    ws.onerror = () => {
      if (!this.stopped) {
        this.callbacks.onStatus?.(
          'error',
          'Live voice WebSocket connection failed. Use turn-based mic or text fallback.'
        );
      }
    };

    ws.onclose = () => {
      if (!this.stopped) {
        this.callbacks.onStatus?.('closed');
      }
    };
  }

  private schedulePcm24kChunk(base64: string): void {
    const ctx = this.outputCtx;
    if (!ctx || this.stopped) return;
    const samples = base64Int16ToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.02, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;
    this.activeSources.add(source);
    this.callbacks.onSpeakingChange?.(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.callbacks.onSpeakingChange?.(false);
      }
    };
    source.start(startAt);
  }

  clearAudioQueue(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    } else {
      this.nextStartTime = 0;
    }
    this.callbacks.onSpeakingChange?.(false);
  }

  sendText(text: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && text.trim()) {
      this.ws.send(JSON.stringify({ type: 'text', text: text.trim() }));
    }
  }

  updateLexicon(
    trainedLexemes: VerifiedLexemeRecord[],
    lexiconEntries: VerifiedLexemeRecord[],
    announce = true
  ): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'update_lexicon',
          trainedLexemes: trainedLexemes.slice(0, 40),
          lexiconEntries: lexiconEntries.slice(0, 30),
          announce,
        })
      );
    }
  }

  stop(): void {
    this.stopped = true;
    this.clearAudioQueue();

    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      try {
        this.processorNode.disconnect();
      } catch {}
      this.processorNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {}
      this.sourceNode = null;
    }
    if (this.silentGainNode) {
      try {
        this.silentGainNode.disconnect();
      } catch {}
      this.silentGainNode = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close();
        }
      } catch {}
      this.ws = null;
    }
    this.callbacks.onAnalyser?.(null);
    this.callbacks.onStatus?.('closed');
  }
}
