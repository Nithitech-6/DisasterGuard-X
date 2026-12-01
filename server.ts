import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, Type, type LiveServerMessage } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '1mb' }));

function getGeminiClient(apiVersion?: string): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  res.json({
    status: 'ok',
    geminiConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
    timestamp: new Date().toISOString(),
  });
});

interface AssistantContextPayload {
  locationName?: string;
  latitude?: number;
  longitude?: number;
  weatherFetchedAt?: string;
  weatherSummary?: string;
  rainfall24hMm?: number;
  eonetFetchedAt?: string;
  activeEventsCount?: number;
  indiaRegionEventsCount?: number;
  sampleEvents?: Array<{
    id: string;
    title: string;
    category: string;
    date: string;
    link: string;
  }>;
  officialAlertsStatus?: string;
  officialAlertsSource?: string;
  officialAlertsCount?: number;
  officialAlerts?: Array<{
    event: string;
    headline: string;
    severity: string;
    senderName: string;
    webUrl: string;
  }>;
  floodRiskDatasets?: Array<{
    zoneName: string;
    riskTier: string;
    elevationM: string;
    datasetType: string;
  }>;
  satelliteScenarios?: Array<{
    title: string;
    sensor: string;
    floodedAreaKm2: number;
    baselineWaterKm2: number;
    affectedCroplandPct: number;
    affectedRoadKm: number;
    methodologyNote: string;
    datasetType: string;
  }>;
}

interface AssistantHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

app.post('/api/assistant', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable live AI Disaster Assistant responses.',
    });
    return;
  }

  const body = req.body as {
    message?: string;
    history?: AssistantHistoryItem[];
    context?: AssistantContextPayload;
  };

  const userMessage = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!userMessage) {
    res.status(400).json({ error: 'Message prompt is required.' });
    return;
  }

  const serverNowIso = new Date().toISOString();
  const contextBlock = body?.context
    ? JSON.stringify(body.context, null, 2)
    : 'No live telemetry context attached by user.';

  const historyBlock = Array.isArray(body?.history)
    ? body.history
        .slice(-6)
        .map((item) => `${item.role === 'user' ? 'User' : 'Assistant'}: ${item.content}`)
        .join('\n')
    : '';

  const systemInstruction = [
    'You are DISASTERGUARD AI (India Edition), a factual, calm, evidence-linked disaster intelligence and preparedness analyst focused on India.',
    'Core Integrity Rules:',
    '1. NEVER fabricate current weather conditions, rainfall numbers, IMD color warnings, or emergency alerts.',
    '2. If live weather or official alerts are missing or not attached in context, state that explicitly in both availableEvidence and uncertainty.',
    '3. Clearly distinguish between LIVE API telemetry (NASA EONET v3, Open-Meteo Forecast, NWS CAP when in US) and SIMULATED/REFERENCE datasets (Flood-Risk GeoJSON zones, Sentinel-1/2 satellite flood demonstrations).',
    '4. Frame preparedness checklists, cyclone/monsoon guidance, and emergency numbers for India (NDMA SACHET, IMD, CWC, INCOIS, NDRF, ERSS 112, DEOC 1077, SEOC 1070, ISRO Bhuvan & NavIC).',
    '5. Populate sources strictly with accurate URLs from the supplied context or authoritative portals (https://sachet.ndma.gov.in, https://mausam.imd.gov.in, https://bhuvan.nrsc.gov.in, https://incois.gov.in, https://ffs.india-water.gov.in, https://eonet.gsfc.nasa.gov, https://open-meteo.com).',
  ].join('\n');

  const prompt = [
    `SERVER_TIME_UTC: ${serverNowIso}`,
    'ATTACHED PLATFORM TELEMETRY & DATASETS:',
    contextBlock,
    historyBlock ? `\nRECENT CONVERSATION:\n${historyBlock}` : '',
    `\nUSER QUESTION:\n${userMessage}`,
  ]
    .filter(Boolean)
    .join('\n');

  const generateWithRetry = async () => {
    const delaysMs = [600, 1400];
    let lastError: unknown;
    for (let attempt = 0; attempt <= delaysMs.length; attempt++) {
      try {
        return await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: {
                  type: Type.STRING,
                  description:
                    'Direct, clear intelligence summary answering the user question without fabricating missing conditions or warnings.',
                },
                availableEvidence: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    'Specific observed telemetry values, dataset attributes, or explicit notice of missing live feeds from context.',
                },
                sources: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      url: { type: Type.STRING },
                      sourceType: { type: Type.STRING },
                    },
                    required: ['label', 'url', 'sourceType'],
                  },
                  description: 'Authoritative sources and telemetry links supporting the response.',
                },
                timestamp: {
                  type: Type.STRING,
                  description:
                    'Relevant telemetry observation timestamp(s) from context or server UTC response timestamp.',
                },
                uncertainty: {
                  type: Type.STRING,
                  description:
                    'Transparent explanation of forecast uncertainty, simulated-vs-live data boundaries, and alert coverage gaps.',
                },
                recommendedPreparedness: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '3 to 6 concrete, actionable preparedness checklist steps or verification actions.',
                },
              },
              required: [
                'summary',
                'availableEvidence',
                'sources',
                'timestamp',
                'uncertainty',
                'recommendedPreparedness',
              ],
            },
          },
        });
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE');
        if (!isTransient || attempt === delaysMs.length) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, delaysMs[attempt]));
      }
    }
    throw lastError;
  };

  try {
    const response = await generateWithRetry();

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw) as {
      summary: string;
      availableEvidence: string[];
      sources: Array<{ label: string; url: string; sourceType: string }>;
      timestamp: string;
      uncertainty: string;
      recommendedPreparedness: string[];
    };

    res.json({
      ...parsed,
      model: 'gemini-4-hydrogen',
      generatedAt: serverNowIso,
    });
  } catch (error) {
    const rawMsg =
      error instanceof Error ? error.message : 'Failed to generate response from Gemini API.';
    const friendlyMsg = rawMsg.includes('UNAVAILABLE') || rawMsg.includes('503')
      ? 'Gemini API is experiencing temporary high demand (503). Please retry in a few seconds.'
      : rawMsg;
    res.status(502).json({ error: friendlyMsg });
  }
});

app.post('/api/voiceover', async (req, res) => {
  const ai = getGeminiClient('v1beta');
  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable Gemini Voice-Over.',
    });
    return;
  }

  const body = req.body as {
    text?: string;
    voiceName?: string;
    style?: string;
  };

  const scriptText = typeof body?.text === 'string' ? body.text.trim().slice(0, 1800) : '';
  if (!scriptText) {
    res.status(400).json({ error: 'Voice-over text script is required.' });
    return;
  }

  const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
  const voiceName =
    typeof body?.voiceName === 'string' && allowedVoices.has(body.voiceName)
      ? body.voiceName
      : 'Kore';
  const styleText =
    typeof body?.style === 'string' && body.style.trim()
      ? body.style.trim().slice(0, 180)
      : 'Calm, crisp disaster operations briefer';

  const invokeTts = async (includeMetadata: boolean, includeSpeechConfig: boolean) => {
    const part = includeMetadata
      ? { text: scriptText, speechMetadata: { style: styleText } }
      : { text: scriptText };
    const config: Record<string, unknown> = {
      responseModalities: ['AUDIO'],
    };
    if (includeSpeechConfig) {
      config.speechConfig = {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      };
    }
    return ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [{ role: 'user', parts: [part] }],
      config,
    });
  };

  const runTtsWithRetry = async () => {
    const delaysMs = [600, 1400];
    let includeMetadata = true;
    let includeSpeechConfig = true;
    let lastError: unknown;

    for (let attempt = 0; attempt <= delaysMs.length + 1; attempt++) {
      try {
        return await invokeTts(includeMetadata, includeSpeechConfig);
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('INVALID_ARGUMENT') || msg.includes('Unknown name')) {
          if (includeMetadata) {
            includeMetadata = false;
            continue;
          }
          if (includeSpeechConfig) {
            includeSpeechConfig = false;
            continue;
          }
          throw err;
        }
        const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE');
        if (!isTransient || attempt >= delaysMs.length) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, delaysMs[attempt]));
      }
    }
    throw lastError;
  };

  try {
    const response = await runTtsWithRetry();
    const audioPart = response.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data
    );
    const audioBase64 = audioPart?.inlineData?.data;
    if (!audioBase64) {
      res.status(502).json({ error: 'Gemini TTS returned no audio payload.' });
      return;
    }
    res.json({
      audioBase64,
      mimeType: audioPart?.inlineData?.mimeType || 'audio/wav',
      model: 'gemini-3.8-flash-lite-tts',
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    const rawMsg =
      error instanceof Error ? error.message : 'Failed to synthesize Gemini Voice-Over.';
    const friendlyMsg =
      rawMsg.includes('UNAVAILABLE') || rawMsg.includes('503')
        ? 'Gemini TTS service is temporarily busy (503). Please retry in a few seconds.'
        : rawMsg;
    res.status(502).json({ error: friendlyMsg });
  }
});

async function startServer() {
  const server = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/api/live-voice') {
      liveWss.handleUpgrade(request, socket, head, (ws) => {
        liveWss.emit('connection', ws, request);
      });
    }
  });

  liveWss.on('connection', async (clientWs: WebSocket, request) => {
    const ai = getGeminiClient('v1beta');
    if (!ai) {
      clientWs.send(
        JSON.stringify({
          error: 'GEMINI_API_KEY is not configured on the server.',
        })
      );
      clientWs.close();
      return;
    }

    const reqUrl = new URL(request.url || '/api/live-voice', `http://localhost:${PORT}`);
    const region = reqUrl.searchParams.get('region') || 'Pulicat Lake & Sriharikota (TN–AP Border)';
    const windKmh = reqUrl.searchParams.get('windKmh') || 'unavailable';
    const windDir = reqUrl.searchParams.get('windDir') || '';
    const rainMm = reqUrl.searchParams.get('rainMm') || 'unavailable';
    const hazardFocus =
      reqUrl.searchParams.get('hazardFocus') ||
      'Coastal wind surge, Buckingham Canal overflow, and TN-AP border exposure';

    const systemInstruction = [
      'You are DISASTERGUARD AI Live Voice Operations Analyst for India.',
      `Currently monitored geospatial region: ${region}.`,
      `Geospatial hazard focus: ${hazardFocus}.`,
      `Observed live Open-Meteo wind: ${windKmh} km/h ${windDir}; 24h rain: ${rainMm} mm.`,
      'Rules: Keep spoken answers concise, factual, calm, and actionable (under 4 sentences unless asked for a checklist).',
      'Never fabricate active IMD warnings or official emergency alerts; direct users to NDMA SACHET (1078 / sachet.ndma.gov.in), ERSS 112, and DEOC 1077 for official bulletins.',
    ].join(' ');

    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;

    try {
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ ready: true, model: 'gemini-3.8-live' }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: err instanceof Error ? err.message : 'Gemini Live stream error.',
                })
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } catch (err) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: err instanceof Error ? err.message : 'Failed to connect to Gemini Live API.',
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (msg.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text) {
          liveSession.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // Ignore malformed frames
      }
    });

    clientWs.on('close', () => {
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    });
  });

  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`DISASTERGUARD AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
