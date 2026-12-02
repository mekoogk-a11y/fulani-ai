import React, { useEffect, useRef } from 'react';

interface VoiceWaveformProps {
  isRecording: boolean;
  isSpeaking: boolean;
  isThinking: boolean;
  analyserNode: AnalyserNode | null;
  statusLabel: string;
}

export function VoiceWaveform({
  isRecording,
  isSpeaking,
  isThinking,
  analyserNode,
  statusLabel,
}: VoiceWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    const freqData = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      const centerY = height / 2;
      const barCount = 40;
      const gap = 4;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);

      ctx.clearRect(0, 0, width, height);

      if (analyserNode && freqData && isRecording) {
        analyserNode.getByteFrequencyData(freqData);
      }

      phase += isRecording ? 0.14 : isSpeaking ? 0.12 : isThinking ? 0.08 : 0.03;

      for (let i = 0; i < barCount; i++) {
        let ratio = 0.1;

        if (isRecording && freqData) {
          const binIdx = Math.min(
            freqData.length - 1,
            Math.floor((i / barCount) * (freqData.length * 0.55))
          );
          const norm = freqData[binIdx] / 255;
          const fallbackWave = 0.16 + 0.14 * Math.abs(Math.sin(phase + i * 0.35));
          ratio = Math.max(norm, fallbackWave);
        } else if (isSpeaking) {
          const env = Math.sin((i / barCount) * Math.PI);
          ratio = 0.15 + env * (0.38 + 0.38 * Math.abs(Math.sin(phase * 1.4 + i * 0.42)));
        } else if (isThinking) {
          ratio = 0.12 + 0.22 * (0.5 + 0.5 * Math.sin(phase + i * 0.48));
        } else {
          const env = Math.sin((i / barCount) * Math.PI);
          ratio = 0.08 + env * 0.08 * (0.5 + 0.5 * Math.sin(phase + i * 0.25));
        }

        const barHeight = Math.max(4, ratio * (height - 10));
        const x = i * (barWidth + gap);
        const y = centerY - barHeight / 2;

        const isCenterCrest = i > barCount * 0.35 && i < barCount * 0.65;
        if (isRecording) {
          ctx.fillStyle = isCenterCrest ? '#D97706' : '#9A3412';
        } else if (isSpeaking) {
          ctx.fillStyle = isCenterCrest ? '#047857' : '#10B981';
        } else if (isThinking) {
          ctx.fillStyle = '#D97706';
        } else {
          ctx.fillStyle = isCenterCrest
            ? 'rgba(154, 52, 18, 0.48)'
            : 'rgba(120, 113, 108, 0.32)';
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [analyserNode, isRecording, isSpeaking, isThinking]);

  return (
    <div className="w-full rounded-xl bg-[#F4EFE6] dark:bg-[#1E1B18] border border-[#E2DDD2] dark:border-[#332E28] px-3.5 py-2.5 flex items-center gap-3">
      <canvas
        ref={canvasRef}
        width={360}
        height={40}
        aria-label={statusLabel}
        className="flex-1 min-w-0 h-10"
      />
      <div className="flex items-center gap-2 text-xs font-medium shrink-0">
        <span
          className={`w-2 h-2 rounded-full ${
            isRecording
              ? 'bg-[#9A3412] dark:bg-[#D97706] animate-pulse'
              : isSpeaking
              ? 'bg-emerald-600 animate-pulse'
              : isThinking
              ? 'bg-[#D97706] animate-ping'
              : 'bg-[#A8A29E] dark:bg-[#57534E]'
          }`}
        />
        <span className="text-[#57534E] dark:text-[#C7C1B8] whitespace-nowrap">
          {statusLabel}
        </span>
      </div>
    </div>
  );
}
