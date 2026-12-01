import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Clock,
  ExternalLink,
  FileSearch,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import { DataProvenanceBanner } from '../components/common/DataProvenanceBanner';
import { VoiceBriefingButton } from '../components/common/VoiceBriefingButton';
import { queryDisasterAssistant } from '../services/assistantService';
import {
  base64PcmToAudioBuffer,
  pcmFloat32ToBase64,
} from '../services/voiceService';
import type {
  AssistantMessage,
  EonetFeedResult,
  MonitoredLocation,
  OfficialAlertsResult,
  WeatherFeedResult,
} from '../types/disaster';

interface AiAssistantPageProps {
  location: MonitoredLocation;
  eonetFeed: EonetFeedResult | null;
  weatherFeed: WeatherFeedResult | null;
  officialAlerts: OfficialAlertsResult | null;
}

const SUGGESTED_TASKS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Summarize Weather & Rainfall',
    prompt:
      'Summarize the current Open-Meteo weather conditions and 24-hour rainfall forecast for the monitored Indian location, noting exact timestamps and uncertainty.',
  },
  {
    label: 'Explain Flood-Risk Datasets',
    prompt:
      'Explain the available flood-risk GeoJSON datasets in this platform, which Indian basins they cover, and why they are reference layers rather than live warnings.',
  },
  {
    label: 'Verify Official Alerts',
    prompt:
      'Summarize the verified official alert status for the monitored region and list the authoritative Indian warning portals to check.',
  },
  {
    label: 'Explain Satellite Analysis',
    prompt:
      'Explain the Sentinel-1 SAR and Sentinel-2 optical flood extent analysis results available in the Remote Sensing module, including inundated area and cropland impact.',
  },
  {
    label: 'Generate Preparedness Checklist',
    prompt:
      'Generate a structured 72-hour household monsoon flood and Bay of Bengal cyclone preparedness checklist tailored to India.',
  },
  {
    label: 'Analyze Active Hazards (EONET)',
    prompt:
      'Summarize active NASA EONET natural events across South Asia and globally, highlighting relevant hazard categories.',
  },
];

export function AiAssistantPage({
  location,
  eonetFeed,
  weatherFeed,
  officialAlerts,
}: AiAssistantPageProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome-msg',
      role: 'assistant',
      content:
        'DISASTERGUARD Intelligence Analyst is ready to answer disaster-related questions, summarize live Open-Meteo weather, explain flood-risk and Sentinel satellite datasets, verify official alert status, and generate NDMA-aligned preparedness checklists.',
      availableEvidence: [
        `Monitored Region: ${location.name} (${location.latitude.toFixed(3)}, ${location.longitude.toFixed(3)})`,
        `Live EONET Events Loaded: ${eonetFeed?.events.length ?? 0}`,
        `Weather Telemetry: ${
          weatherFeed
            ? `${weatherFeed.current.temperatureC}°C · ${weatherFeed.current.weatherLabel} · Wind ${weatherFeed.current.windSpeedKmh.toFixed(1)} km/h ${weatherFeed.current.windCardinal}`
            : 'Syncing...'
        }`,
      ],
      sources: [
        {
          label: 'NDMA SACHET (CAP Alerts)',
          url: 'https://sachet.ndma.gov.in/',
          sourceType: 'Official Portal',
        },
        {
          label: 'IMD Mausam',
          url: 'https://mausam.imd.gov.in/',
          sourceType: 'Official Portal',
        },
        {
          label: 'NASA EONET v3',
          url: 'https://eonet.gsfc.nasa.gov/',
          sourceType: 'Live Feed',
        },
        {
          label: 'Open-Meteo Weather API',
          url: 'https://open-meteo.com/',
          sourceType: 'Live Feed',
        },
      ],
      observationTimestamp: weatherFeed?.fetchedAt || new Date().toISOString(),
      uncertainty:
        'Only live telemetry attached from Open-Meteo, NASA EONET, and NWS CAP (U.S. only) represents real-time data. Flood-risk GeoJSON polygons and Sentinel-1/2 flood masks are simulated reference datasets.',
      recommendedPreparedness: [
        'Enable "Attach Platform Telemetry & Datasets" when requesting location-specific weather or hazard summaries.',
        'Verify official Indian warnings directly on NDMA SACHET or IMD Mausam before acting.',
      ],
      timestamp: new Date().toISOString(),
    },
  ]);

  const [input, setInput] = useState('');
  const [includeLiveContext, setIncludeLiveContext] = useState(true);
  const [loading, setLoading] = useState(false);

  // Gemini Live Voice Session state & refs (no stale closures inside onaudioprocess)
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'active'>('idle');
  const [micMuted, setMicMuted] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveUserTranscript, setLiveUserTranscript] = useState('');
  const [liveModelTranscript, setLiveModelTranscript] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const micMutedRef = useRef<boolean>(false);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  function stopScheduledOutputAudio() {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    }
    activeSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }

  function disconnectLiveVoice() {
    stopScheduledOutputAudio();
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      void inputAudioCtxRef.current.close();
      inputAudioCtxRef.current = null;
    }
    if (outputAudioCtxRef.current) {
      void outputAudioCtxRef.current.close();
      outputAudioCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    setLiveStatus('idle');
  }

  useEffect(() => {
    return () => {
      disconnectLiveVoice();
    };
  }, []);

  async function startLiveVoiceSession() {
    if (liveStatus !== 'idle') return;
    setLiveError(null);
    setLiveUserTranscript('');
    setLiveModelTranscript('');
    setLiveStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const next24hRain = weatherFeed
        ? weatherFeed.hourly.reduce((sum, pt) => sum + pt.precipitationMm, 0).toFixed(1)
        : 'unavailable';

      const qs = new URLSearchParams({
        region: location.name,
        windKmh: weatherFeed ? weatherFeed.current.windSpeedKmh.toFixed(1) : 'unavailable',
        windDir: weatherFeed
          ? `${weatherFeed.current.windDirectionDeg}° ${weatherFeed.current.windCardinal}`
          : '',
        rainMm: next24hRain,
        hazardFocus: location.hazardFocus || location.region,
      });

      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live-voice?${qs.toString()}`);
      wsRef.current = ws;

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (micMutedRef.current) return;
        const activeWs = wsRef.current;
        if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
        const base64 = pcmFloat32ToBase64(e.inputBuffer.getChannelData(0));
        activeWs.send(JSON.stringify({ audio: base64 }));
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);

      ws.onmessage = (event) => {
        const msg = JSON.parse(String(event.data)) as {
          ready?: boolean;
          audio?: string;
          interrupted?: boolean;
          inputTranscript?: string;
          outputTranscript?: string;
          error?: string;
        };

        if (msg.error) {
          setLiveError(msg.error);
          disconnectLiveVoice();
          return;
        }

        if (msg.ready) {
          setLiveStatus('active');
        }

        if (msg.inputTranscript) {
          setLiveUserTranscript((prev) => `${prev}${msg.inputTranscript}`.slice(-280));
        }
        if (msg.outputTranscript) {
          setLiveModelTranscript((prev) => `${prev}${msg.outputTranscript}`.slice(-420));
        }

        if (msg.interrupted) {
          stopScheduledOutputAudio();
        }

        if (msg.audio && outputAudioCtxRef.current) {
          const ctx = outputAudioCtxRef.current;
          const buffer = base64PcmToAudioBuffer(ctx, msg.audio, 24000);
          const bufferSource = ctx.createBufferSource();
          bufferSource.buffer = buffer;
          bufferSource.connect(ctx.destination);

          const startAt = Math.max(nextStartTimeRef.current, ctx.currentTime + 0.02);
          bufferSource.start(startAt);
          nextStartTimeRef.current = startAt + buffer.duration;

          activeSourcesRef.current.add(bufferSource);
          bufferSource.onended = () => {
            activeSourcesRef.current.delete(bufferSource);
          };
        }
      };

      ws.onerror = () => {
        setLiveError('Live Voice WebSocket connection error.');
        disconnectLiveVoice();
      };

      ws.onclose = () => {
        if (wsRef.current) {
          disconnectLiveVoice();
        }
      };
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : 'Microphone access or Gemini Live session failed to start.'
      );
      disconnectLiveVoice();
    }
  }

  function sendLiveRegionBriefPrompt() {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    setLiveModelTranscript('');
    ws.send(
      JSON.stringify({
        text: `Give me a concise spoken flood and wind status briefing for ${location.name} based on the attached Open-Meteo wind and hazard focus.`,
      })
    );
  }

  async function sendPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: AssistantMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const reply = await queryDisasterAssistant({
        message: trimmed,
        history: historyPayload,
        includeLiveContext,
        location,
        weather: weatherFeed,
        events: eonetFeed?.events ?? [],
        officialAlerts,
      });

      const assistantMsg: AssistantMessage = {
        id: `ast-${Date.now()}`,
        role: 'assistant',
        content: reply.summary,
        availableEvidence: reply.availableEvidence,
        sources: reply.sources,
        observationTimestamp: reply.timestamp,
        uncertainty: reply.uncertainty,
        recommendedPreparedness: reply.recommendedPreparedness,
        model: reply.model,
        timestamp: reply.generatedAt,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errorMsg: AssistantMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content:
          err instanceof Error
            ? err.message
            : 'Unable to reach Gemini Assistant endpoint. Verify server configuration and secrets.',
        timestamp: new Date().toISOString(),
        error: true,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendPrompt(input);
  }

  return (
    <div className="space-y-4">
      <DataProvenanceBanner
        mode="hybrid"
        sourceLabel="Server-Side Gemini API (/api/assistant · /api/voiceover · /api/live-voice) · Grounded Telemetry"
        updatedAt={weatherFeed?.fetchedAt || eonetFeed?.fetchedAt}
        detailNote="API key stays strictly server-side; live weather and warnings are never fabricated"
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Context, Gemini Live Voice & Structured Task Panel */}
        <aside className="xl:col-span-4 space-y-4">
          {/* Gemini Live Voice Operations Session */}
          <div className="rounded-lg border border-cyan-500/30 bg-[#0B1324] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  Gemini Live Voice Channel
                </h2>
              </div>
              <span
                className={`font-mono text-[10px] ${
                  liveStatus === 'active'
                    ? 'text-emerald-400'
                    : liveStatus === 'connecting'
                    ? 'text-amber-300'
                    : 'text-slate-400'
                }`}
              >
                {liveStatus === 'active'
                  ? 'Connected · 24kHz'
                  : liveStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Standby'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Two-way real-time voice conversation grounded in {location.name} telemetry.
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {liveStatus === 'idle' ? (
                <button
                  type="button"
                  onClick={() => void startLiveVoiceSession()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Start Live Voice</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setMicMuted((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      micMuted
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-[#060B16] text-slate-200'
                    }`}
                  >
                    {micMuted ? (
                      <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    )}
                    <span>{micMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={sendLiveRegionBriefPrompt}
                    disabled={liveStatus !== 'active'}
                    className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50"
                  >
                    Brief Region
                  </button>
                  <button
                    type="button"
                    onClick={disconnectLiveVoice}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                  >
                    <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>End</span>
                  </button>
                </>
              )}
            </div>

            {liveError && <p className="mt-2 text-[11px] text-rose-400">{liveError}</p>}

            {(liveUserTranscript || liveModelTranscript) && (
              <div className="mt-3 space-y-2 rounded-md border border-slate-800 bg-[#060B16] p-2.5 text-[11px]">
                {liveUserTranscript && (
                  <p className="text-slate-400">
                    <span className="font-semibold text-blue-300">Operator:</span>{' '}
                    {liveUserTranscript}
                  </p>
                )}
                {liveModelTranscript && (
                  <p className="text-slate-200">
                    <span className="font-semibold text-cyan-300">Gemini Live:</span>{' '}
                    {liveModelTranscript}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Grounded Evidence Context
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Supplies live Open-Meteo weather, wind vectors, NASA EONET hazards, alert feed status, flood-risk GeoJSON metadata, and Sentinel-1/2 metrics to the server-side Gemini model.
            </p>

            <label className="mt-3 flex items-center justify-between rounded-md border border-slate-800 bg-[#060B16] px-3 py-2.5 text-xs cursor-pointer">
              <span className="font-medium text-slate-200">
                Attach Platform Telemetry &amp; Datasets
              </span>
              <input
                type="checkbox"
                checked={includeLiveContext}
                onChange={(e) => setIncludeLiveContext(e.target.checked)}
                className="accent-cyan-500"
              />
            </label>

            <div className="mt-3 space-y-1.5 text-xs text-slate-400 font-mono tabular-nums">
              <p>Region: {location.name}</p>
              <p>EONET Events: {eonetFeed?.events.length ?? 0}</p>
              <p>
                Open-Meteo Wind:{' '}
                {weatherFeed
                  ? `${weatherFeed.current.windSpeedKmh.toFixed(1)} km/h (${weatherFeed.current.windDirectionDeg}° ${weatherFeed.current.windCardinal})`
                  : '--'}
              </p>
              <p>Official CAP Alerts: {officialAlerts?.alerts.length ?? 0}</p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#0B1324] p-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Intelligence Tasks
            </h3>
            <div className="mt-3 space-y-2">
              {SUGGESTED_TASKS.map((task) => (
                <button
                  key={task.label}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(task.prompt)}
                  className="w-full rounded-md border border-slate-800 bg-[#060B16] px-3 py-2.5 text-left transition-colors hover:border-cyan-500/40 disabled:opacity-50"
                >
                  <p className="text-xs font-semibold text-cyan-300">{task.label}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-2">{task.prompt}</p>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Structured Intelligence Chat Transcript */}
        <section className="xl:col-span-8 flex h-[680px] flex-col rounded-lg border border-slate-800/80 bg-[#0B1324] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-3">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              <h2 className="font-display text-sm font-semibold text-slate-100">
                AI Disaster Intelligence Assistant
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              Structured Evidence · Voice-Over Enabled
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}

                <div
                  className={`max-w-2xl rounded-lg p-4 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-blue-600/20 border border-blue-500/40 text-slate-100'
                      : msg.error
                      ? 'bg-rose-950/30 border border-rose-500/40 text-rose-200'
                      : 'bg-[#060B16] border border-slate-800 text-slate-200'
                  }`}
                >
                  {msg.role === 'user' || msg.error ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <div className="space-y-3.5">
                      {/* 1. Summary + Gemini Voice-Over */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                            Summary
                          </p>
                          <VoiceBriefingButton
                            compact
                            label="Voice-Over"
                            script={`${msg.content} ${
                              msg.recommendedPreparedness?.length
                                ? 'Key preparedness steps: ' +
                                  msg.recommendedPreparedness.slice(0, 3).join(' ')
                                : ''
                            }`}
                          />
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-100">
                          {msg.content}
                        </p>
                      </div>

                      {/* 2. Available Evidence */}
                      {msg.availableEvidence && msg.availableEvidence.length > 0 && (
                        <div className="border-t border-slate-800 pt-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                            <FileSearch className="h-3.5 w-3.5 text-cyan-400" />
                            <span>Available Evidence</span>
                          </p>
                          <ul className="mt-1.5 space-y-1 text-xs text-slate-300 list-disc pl-4">
                            {msg.availableEvidence.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* 3. Source & 4. Timestamp */}
                      <div className="grid grid-cols-1 gap-3 border-t border-slate-800 pt-3 sm:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Source
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {(msg.sources ?? []).map((src, idx) => (
                              <a
                                key={idx}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-slate-800 bg-[#0B1324] px-2 py-1 text-[11px] text-cyan-300 hover:border-cyan-500/50 transition-colors"
                              >
                                <span>{src.label}</span>
                                <span className="text-slate-500">· {src.sourceType}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ))}
                          </div>
                        </div>

                        <div>
                          <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            <Clock className="h-3 w-3" />
                            <span>Timestamp</span>
                          </p>
                          <p className="mt-1.5 font-mono text-xs tabular-nums text-slate-300">
                            {msg.observationTimestamp || msg.timestamp}
                          </p>
                        </div>
                      </div>

                      {/* 5. Uncertainty */}
                      {msg.uncertainty && (
                        <div className="border-t border-slate-800 pt-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                            <AlertCircle className="h-3.5 w-3.5" />
                            <span>Uncertainty &amp; Limitations</span>
                          </p>
                          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                            {msg.uncertainty}
                          </p>
                        </div>
                      )}

                      {/* 6. Recommended Preparedness Information */}
                      {msg.recommendedPreparedness && msg.recommendedPreparedness.length > 0 && (
                        <div className="border-t border-slate-800 pt-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Recommended Preparedness Information</span>
                          </p>
                          <ul className="mt-1.5 space-y-1 text-xs text-slate-200 list-disc pl-4">
                            {msg.recommendedPreparedness.map((act, idx) => (
                              <li key={idx}>{act}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {msg.role === 'user' && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-blue-500/40 bg-blue-600/20 text-blue-300">
                    <User className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-3 text-xs text-slate-400">
                <Bot className="h-4 w-4 text-cyan-400 animate-pulse" />
                <span>Analyzing telemetry and preparing structured intelligence brief...</span>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-3 border-t border-slate-800/80 bg-[#060B16] p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about weather, flood-risk datasets, satellite analysis, alerts, or preparedness..."
              className="flex-1 rounded-md border border-slate-800 bg-[#0B1324] px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-2 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Analyze</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
