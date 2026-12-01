import { useEffect, useRef, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import { requestGeminiVoiceOver } from '../../services/voiceService';

interface VoiceBriefingButtonProps {
  script: string;
  label?: string;
  stylePrompt?: string;
  compact?: boolean;
}

export function VoiceBriefingButton({
  script,
  label = 'Gemini Voice-Over',
  stylePrompt,
  compact = false,
}: VoiceBriefingButtonProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  function stopPlayback() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setStatus('idle');
  }

  async function handleToggle() {
    if (status === 'playing') {
      stopPlayback();
      return;
    }
    if (status === 'loading') return;

    const trimmed = script.trim();
    if (!trimmed) return;

    setStatus('loading');
    setErrorMsg(null);
    try {
      const result = await requestGeminiVoiceOver(trimmed, stylePrompt);
      const audio = new Audio(result.audioDataUrl);
      audioRef.current = audio;

      audio.onended = () => {
        setStatus('idle');
        audioRef.current = null;
      };
      audio.onerror = () => {
        setStatus('idle');
        setErrorMsg('Audio playback failed.');
        audioRef.current = null;
      };

      await audio.play();
      setStatus('playing');
    } catch (err) {
      setStatus('idle');
      setErrorMsg(err instanceof Error ? err.message : 'Voice-over unavailable.');
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={status === 'loading' || !script.trim()}
        className={`inline-flex items-center gap-1.5 rounded-md border font-medium transition-colors whitespace-nowrap ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        } ${
          status === 'playing'
            ? 'border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
        } disabled:opacity-50`}
      >
        {status === 'loading' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : status === 'playing' ? (
          <Square className="h-3 w-3 fill-current" aria-hidden="true" />
        ) : (
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>
          {status === 'loading'
            ? 'Synthesizing...'
            : status === 'playing'
            ? 'Stop Voice-Over'
            : label}
        </span>
      </button>
      {errorMsg && <span className="text-[11px] text-rose-400">{errorMsg}</span>}
    </div>
  );
}
