'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Settings,
  Send,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import { VoiceVisualizer } from './VoiceVisualizer';
import { InfoPanel } from './InfoPanels';
import { SettingsModal } from './SettingsModal';
import type {
  AssistantStatus,
  DeviceItem,
  JarvisState,
  PanelId,
  PendingConfirmation,
} from '@/lib/types';

const DEFAULT_PANEL_ORDER: PanelId[] = [
  'weather',
  'calendar',
  'reminders',
  'devices',
  'activity',
];

const INITIAL_STATE: JarvisState = {
  facts: [],
  reminders: [],
  calendar: [],
  devices: [],
  activity: [],
};

const STORAGE_KEYS = {
  state: 'jarvis_state_v1',
  panelOrder: 'jarvis_panel_order_v1',
  hiddenPanels: 'jarvis_hidden_panels_v1',
  prefs: 'jarvis_prefs_v1',
};

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const STATUS_DISPLAY: Record<AssistantStatus, string> = {
  standby: 'Standby',
  listening: 'Listening',
  processing: 'Processing',
  speaking: 'Speaking',
  confirmed: 'Confirmed',
};

export function JarvisDashboard() {
  const [status, setStatus] = useState<AssistantStatus>('standby');
  const [audioLevel, setAudioLevel] = useState(0);
  const [state, setState] = useState<JarvisState>(INITIAL_STATE);
  const [now, setNow] = useState<Date | null>(null);

  const [panelOrder, setPanelOrder] = useState<PanelId[]>(DEFAULT_PANEL_ORDER);
  const [hiddenPanels, setHiddenPanels] = useState<PanelId[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [muted, setMuted] = useState(false);
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [staticMode, setStaticMode] = useState(false);

  const [inputText, setInputText] = useState('');
  const [lastSpeaker, setLastSpeaker] = useState<'Jarvis' | 'You'>('Jarvis');
  const [displayMessage, setDisplayMessage] = useState(
    'Good day. All systems are nominal and standing by.'
  );
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation | null>(null);
  const [ttsStatus, setTtsStatus] = useState<'elevenlabs' | 'browser' | 'muted'>(
    'elevenlabs'
  );
  const [speechSupported, setSpeechSupported] = useState(false);

  const historyRef = useRef<Array<{ role: 'user' | 'assistant'; text: string }>>(
    []
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRafRef = useRef<number>(0);
  const activeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const statusRef = useRef<AssistantStatus>('standby');

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Clock
  useEffect(() => {
    const init = setTimeout(() => setNow(new Date()), 0);
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearTimeout(init);
      clearInterval(timer);
    };
  }, []);

  // Load initial state & preferences
  useEffect(() => {
    (async () => {
      setSpeechSupported(Boolean(getSpeechRecognitionCtor()));

      if (typeof window !== 'undefined') {
        const media = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (media.matches) setReducedMotion(true);

        try {
          const savedOrder = localStorage.getItem(STORAGE_KEYS.panelOrder);
          if (savedOrder) {
            const parsed = JSON.parse(savedOrder) as PanelId[];
            if (Array.isArray(parsed) && parsed.length > 0) setPanelOrder(parsed);
          }
          const savedHidden = localStorage.getItem(STORAGE_KEYS.hiddenPanels);
          if (savedHidden) {
            setHiddenPanels(JSON.parse(savedHidden) as PanelId[]);
          }
          const savedPrefs = localStorage.getItem(STORAGE_KEYS.prefs);
          if (savedPrefs) {
            const p = JSON.parse(savedPrefs) as {
              muted?: boolean;
              wakeWordEnabled?: boolean;
              reducedMotion?: boolean;
              staticMode?: boolean;
            };
            if (typeof p.muted === 'boolean') setMuted(p.muted);
            if (typeof p.wakeWordEnabled === 'boolean')
              setWakeWordEnabled(p.wakeWordEnabled);
            if (typeof p.reducedMotion === 'boolean')
              setReducedMotion(p.reducedMotion);
            if (typeof p.staticMode === 'boolean') setStaticMode(p.staticMode);
          }
        } catch {
          // ignore storage errors
        }
      }

      try {
        const localRaw = localStorage.getItem(STORAGE_KEYS.state);
        const localState = localRaw
          ? (JSON.parse(localRaw) as JarvisState)
          : null;

        const res = await fetch('/api/memory');
        if (res.ok) {
          const serverState = (await res.json()) as JarvisState;
          if (localState && localState.facts.length > serverState.facts.length) {
            setState(localState);
            await fetch('/api/memory', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'sync', state: localState }),
            });
          } else {
            setState(serverState);
            localStorage.setItem(STORAGE_KEYS.state, JSON.stringify(serverState));
          }
        } else if (localState) {
          setState(localState);
        }
      } catch {
        // fallback silently
      }
    })();
  }, []);

  // Persist layout & preferences
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.panelOrder, JSON.stringify(panelOrder));
      localStorage.setItem(
        STORAGE_KEYS.hiddenPanels,
        JSON.stringify(hiddenPanels)
      );
      localStorage.setItem(
        STORAGE_KEYS.prefs,
        JSON.stringify({ muted, wakeWordEnabled, reducedMotion, staticMode })
      );
    } catch {
      // ignore
    }
  }, [panelOrder, hiddenPanels, muted, wakeWordEnabled, reducedMotion, staticMode]);

  const persistState = useCallback((next: JarvisState) => {
    setState(next);
    try {
      localStorage.setItem(STORAGE_KEYS.state, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const flashConfirmedThenStandby = useCallback(() => {
    setStatus('confirmed');
    setTimeout(() => {
      setStatus((curr) => (curr === 'confirmed' ? 'standby' : curr));
    }, 1400);
  }, []);

  const speakReply = useCallback(
    async (text: string, wasActionCompleted: boolean) => {
      if (muted) {
        setTtsStatus('muted');
        if (wasActionCompleted) flashConfirmedThenStandby();
        else setStatus('standby');
        return;
      }

      setStatus('speaking');

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });

        if (!res.ok) {
          throw new Error('ElevenLabs unavailable');
        }

        setTtsStatus('elevenlabs');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);

        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current = null;
        }

        const audio = new Audio(url);
        audioRef.current = audio;

        let ctx: AudioContext | null = null;
        let rafId = 0;

        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext })
              .webkitAudioContext;
          ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => {});
          }
          if (ctx.state === 'running') {
            const source = ctx.createMediaElementSource(audio);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            source.connect(analyser);
            analyser.connect(ctx.destination);
            const data = new Uint8Array(analyser.frequencyBinCount);

            const pump = () => {
              if (audio.paused || audio.ended) return;
              analyser.getByteFrequencyData(data);
              const avg =
                data.reduce((sum, val) => sum + val, 0) / (data.length * 255);
              setAudioLevel(Math.min(1, avg * 2.4));
              rafId = requestAnimationFrame(pump);
            };
            audio.onplay = () => {
              rafId = requestAnimationFrame(pump);
            };
          } else {
            ctx.close().catch(() => {});
            ctx = null;
          }
        } catch {
          ctx = null;
        }

        await new Promise<void>((resolve) => {
          const safety = setTimeout(resolve, 25000);
          const done = () => {
            clearTimeout(safety);
            resolve();
          };
          audio.onended = done;
          audio.onerror = done;
          audio.play().catch(done);
        });

        cancelAnimationFrame(rafId);
        setAudioLevel(0);
        URL.revokeObjectURL(url);
        if (ctx) ctx.close().catch(() => {});
      } catch {
        // Graceful fallback to browser speechSynthesis
        setTtsStatus('browser');
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          await new Promise<void>((resolve) => {
            const safety = setTimeout(resolve, 20000);
            const done = () => {
              clearTimeout(safety);
              resolve();
            };
            const utter = new SpeechSynthesisUtterance(text);
            utter.rate = 1.0;
            utter.pitch = 0.95;
            utter.onend = done;
            utter.onerror = done;
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utter);
          });
        }
      }

      if (wasActionCompleted) {
        flashConfirmedThenStandby();
      } else {
        setStatus('standby');
      }
    },
    [muted, flashConfirmedThenStandby]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      setLastSpeaker('You');
      setDisplayMessage(trimmed);
      setStatus('processing');
      setPendingConfirmation(null);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            history: historyRef.current,
            clientState: state,
          }),
        });

        const rawText = await res.text();
        let data: {
          reply?: string;
          error?: string;
          state?: JarvisState;
          actionCompleted?: boolean;
          pendingConfirmation?: PendingConfirmation | null;
        } = {};
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          throw new Error(
            `Server returned HTTP ${res.status}: ${rawText.slice(0, 120)}`
          );
        }

        if (!res.ok || !data.reply) {
          throw new Error(data.error || `Assistant request failed (${res.status}).`);
        }

        historyRef.current = [
          ...historyRef.current.slice(-10),
          { role: 'user', text: trimmed },
          { role: 'assistant', text: data.reply },
        ];

        if (data.state) persistState(data.state);
        if (data.pendingConfirmation) {
          setPendingConfirmation(data.pendingConfirmation);
        }

        setLastSpeaker('Jarvis');
        setDisplayMessage(data.reply);
        await speakReply(data.reply, Boolean(data.actionCompleted));
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'I encountered an unexpected issue.';
        setLastSpeaker('Jarvis');
        setDisplayMessage(msg);
        setStatus('standby');
      }
    },
    [state, persistState, speakReply]
  );

  const stopMicLevelMonitor = useCallback(() => {
    cancelAnimationFrame(micRafRef.current);
    setAudioLevel(0);
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, []);

  const startMicLevelMonitor = useCallback(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (statusRef.current !== 'listening') {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        micStreamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const pump = () => {
          if (statusRef.current !== 'listening') {
            ctx.close().catch(() => {});
            return;
          }
          analyser.getByteFrequencyData(data);
          const avg =
            data.reduce((s, v) => s + v, 0) / (data.length * 255);
          setAudioLevel(Math.min(1, avg * 2.8));
          micRafRef.current = requestAnimationFrame(pump);
        };
        micRafRef.current = requestAnimationFrame(pump);
      })
      .catch(() => {
        // Ignore if mic level monitor cannot attach separately
      });
  }, []);

  const startPushToTalk = useCallback(
    (delayMs = 0) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setLastSpeaker('Jarvis');
        setDisplayMessage(
          'Voice recognition is not supported in this browser. Please use Chrome or Edge, or type in the command bar below.'
        );
        return;
      }

      if (statusRef.current === 'listening') {
        try {
          activeRecRef.current?.stop();
        } catch {
          // ignore
        }
        stopMicLevelMonitor();
        setStatus('standby');
        return;
      }

      // Pause wake-word listener cleanly before starting active capture
      let hadWake = false;
      if (wakeRecRef.current) {
        hadWake = true;
        try {
          wakeRecRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }

      setStatus('listening');
      setLastSpeaker('You');
      setDisplayMessage('Listening…');

      const launchRecognition = () => {
        if (statusRef.current !== 'listening') return;

        const rec = new Ctor();
        activeRecRef.current = rec;
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = 'en-US';

        let finalTranscript = '';
        let latestTranscript = '';

        rec.onresult = (ev) => {
          let interim = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const chunk = ev.results[i][0].transcript;
            if (ev.results[i].isFinal) {
              finalTranscript += chunk + ' ';
            } else {
              interim += chunk;
            }
          }
          const combined = (finalTranscript + interim).trim();
          if (combined) {
            latestTranscript = combined;
            setLastSpeaker('You');
            setDisplayMessage(combined);
          }
        };

        rec.onerror = (ev) => {
          stopMicLevelMonitor();
          activeRecRef.current = null;
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setLastSpeaker('Jarvis');
            setDisplayMessage(
              'Microphone access was denied. Please allow microphone permissions in your browser and try again.'
            );
          } else if (ev.error === 'audio-capture') {
            setLastSpeaker('Jarvis');
            setDisplayMessage(
              'No microphone was detected. Please check your audio input device.'
            );
          } else if (ev.error === 'no-speech') {
            setLastSpeaker('Jarvis');
            setDisplayMessage('I did not hear anything. Please try again.');
          }
          setStatus('standby');
        };

        rec.onend = () => {
          stopMicLevelMonitor();
          activeRecRef.current = null;
          const spoken = (finalTranscript.trim() || latestTranscript.trim());
          if (spoken) {
            void sendMessage(spoken);
          } else {
            setStatus((curr) => (curr === 'listening' ? 'standby' : curr));
          }
        };

        try {
          rec.start();
          startMicLevelMonitor();
        } catch {
          stopMicLevelMonitor();
          setStatus('standby');
        }
      };

      const wait = delayMs || (hadWake ? 250 : 0);
      if (wait > 0) {
        setTimeout(launchRecognition, wait);
      } else {
        launchRecognition();
      }
    },
    [sendMessage, startMicLevelMonitor, stopMicLevelMonitor]
  );

  // Wake phrase "Hey Jarvis" listener (auto-restarts whenever standby & enabled)
  useEffect(() => {
    if (!wakeWordEnabled || status !== 'standby') {
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let cancelled = false;
    let triggered = false;

    const startTimer = setTimeout(() => {
      if (cancelled || statusRef.current !== 'standby') return;

      const rec = new Ctor();
      wakeRecRef.current = rec;
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onresult = (ev) => {
        if (triggered || statusRef.current !== 'standby') return;
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const result = ev.results[i];
          const transcript = result[0].transcript.trim();
          const match = transcript.match(/\b(?:hey|ok|hi)?\s*,?\s*jarvis\b/i);
          if (match && match.index !== undefined) {
            const after = transcript
              .slice(match.index + match[0].length)
              .replace(/^[\s,.:;!?]+/, '')
              .trim();

            if (result.isFinal && after.length > 2) {
              triggered = true;
              try {
                rec.stop();
              } catch {
                // ignore
              }
              wakeRecRef.current = null;
              void sendMessage(after);
              break;
            } else if (result.isFinal || after.length === 0) {
              triggered = true;
              try {
                rec.stop();
              } catch {
                // ignore
              }
              wakeRecRef.current = null;
              startPushToTalk(260);
              break;
            }
          }
        }
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          cancelled = true;
          setWakeWordEnabled(false);
          setLastSpeaker('Jarvis');
          setDisplayMessage(
            'Microphone permission is required for "Hey Jarvis" wake detection.'
          );
        }
      };

      rec.onend = () => {
        if (
          !cancelled &&
          !triggered &&
          wakeWordEnabled &&
          statusRef.current === 'standby'
        ) {
          setTimeout(() => {
            if (!cancelled && statusRef.current === 'standby') {
              try {
                rec.start();
              } catch {
                // ignore restart error
              }
            }
          }, 250);
        }
      };

      try {
        rec.start();
      } catch {
        // ignore
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.stop();
        } catch {
          // ignore
        }
        wakeRecRef.current = null;
      }
    };
  }, [wakeWordEnabled, status, sendMessage, startPushToTalk]);

  // Keyboard shortcut: Space for Push-to-Talk when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      e.preventDefault();
      void startPushToTalk();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startPushToTalk]);

  const handleConfirmAction = async (approved: boolean) => {
    if (!pendingConfirmation) return;
    const action = pendingConfirmation;
    setPendingConfirmation(null);

    if (!approved) {
      setLastSpeaker('Jarvis');
      setDisplayMessage('Understood. I have cancelled that action.');
      setStatus('standby');
      return;
    }

    setStatus('processing');
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmedAction: { tool: action.tool, args: action.args },
          clientState: state,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        state?: JarvisState;
        actionCompleted?: boolean;
      };
      if (data.state) persistState(data.state);
      const reply = data.reply || 'Action confirmed.';
      setLastSpeaker('Jarvis');
      setDisplayMessage(reply);
      await speakReply(reply, Boolean(data.actionCompleted));
    } catch {
      setStatus('standby');
    }
  };

  const handleMovePanel = (id: PanelId, dir: -1 | 1) => {
    setPanelOrder((prev) => {
      const idx = prev.indexOf(id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const handleHidePanel = (id: PanelId) => {
    setHiddenPanels((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleTogglePanel = (id: PanelId) => {
    setHiddenPanels((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleToggleReminder = async (id: string) => {
    const res = await fetch('/api/memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'toggle_reminder', reminderId: id }),
    });
    if (res.ok) persistState((await res.json()) as JarvisState);
  };

  const handleAddReminder = async (title: string) => {
    const res = await fetch('/api/memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add_reminder', reminderTitle: title }),
    });
    if (res.ok) {
      persistState((await res.json()) as JarvisState);
      flashConfirmedThenStandby();
    }
  };

  const handleToggleDevice = (device: DeviceItem) => {
    if (device.consequential && device.active) {
      setPendingConfirmation({
        id: `conf-ui-${Date.now()}`,
        tool: 'control_device',
        args: { device_query: device.id, active: false, confirmed: true },
        description: `Unlock/Disarm ${device.name} (${device.room})`,
      });
      setLastSpeaker('Jarvis');
      setDisplayMessage(
        `Please confirm if you wish me to disarm ${device.name}.`
      );
      return;
    }
    void (async () => {
      const res = await fetch('/api/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_device', deviceId: device.id }),
      });
      if (res.ok) {
        persistState((await res.json()) as JarvisState);
        flashConfirmedThenStandby();
      }
    })();
  };

  const visiblePanels = useMemo(
    () => panelOrder.filter((id) => !hiddenPanels.includes(id)),
    [panelOrder, hiddenPanels]
  );

  const leftPanels = visiblePanels.filter((_, i) => i % 2 === 0);
  const rightPanels = visiblePanels.filter((_, i) => i % 2 === 1);

  const formattedTime = now
    ? now.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '--:--:--';

  const formattedDate = now
    ? now.toLocaleDateString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '---';

  return (
    <div className={`jarvis-shell ${reducedMotion ? 'reduced-motion' : ''}`}>
      {/* Top Status & Telemetry Bar */}
      <header className="top-bar">
        <div className="brand-group">
          <div>
            <h1 className="brand-title">Jarvis</h1>
            <div className="brand-sub">Personal Voice Interface</div>
          </div>
        </div>

        <div
          className="status-pill"
          data-status={status}
          role="status"
          aria-live="polite"
        >
          <span className="status-dot" aria-hidden="true" />
          <span>{STATUS_DISPLAY[status]}</span>
        </div>

        <div className="telemetry-group">
          <div className="sys-status-row" aria-label="System status">
            <span className="sys-chip">
              <span className="sys-chip-dot" aria-hidden="true" />
              Gemini Brain
            </span>
            <span className="sys-chip">
              <span
                className={`sys-chip-dot ${muted || ttsStatus === 'browser' ? 'warn' : ''}`}
                aria-hidden="true"
              />
              {muted
                ? 'Audio Muted'
                : ttsStatus === 'elevenlabs'
                  ? 'ElevenLabs'
                  : 'Browser TTS'}
            </span>
            <span className="sys-chip">Memory: {state.facts.length}</span>
          </div>

          <div className="clock-box" aria-label="Current date and time">
            <div className="clock-time">{formattedTime}</div>
            <div className="clock-date">{formattedDate}</div>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <main className="dashboard-grid">
        {/* Left Panel Column */}
        <div className="panel-column">
          {leftPanels.map((id) => {
            const globalIdx = visiblePanels.indexOf(id);
            return (
              <InfoPanel
                key={id}
                id={id}
                canMoveUp={globalIdx > 0}
                canMoveDown={globalIdx < visiblePanels.length - 1}
                onMove={handleMovePanel}
                onHide={handleHidePanel}
                reminders={state.reminders}
                calendar={state.calendar}
                devices={state.devices}
                activity={state.activity}
                factsCount={state.facts.length}
                onToggleReminder={handleToggleReminder}
                onAddReminder={handleAddReminder}
                onToggleDevice={handleToggleDevice}
              />
            );
          })}
        </div>

        {/* Center Voice Stage */}
        <section className="center-stage" aria-label="Voice Assistant Core">
          <VoiceVisualizer
            status={status}
            audioLevel={audioLevel}
            reducedMotion={reducedMotion}
            staticMode={staticMode}
          />

          <div
            className={`transcript-card ${pendingConfirmation ? 'has-confirmation' : ''}`}
            aria-live="polite"
          >
            <div className="transcript-role">{lastSpeaker}</div>
            <p className="transcript-text">{displayMessage}</p>

            {pendingConfirmation && (
              <div className="confirmation-bar">
                <span className="confirmation-label">
                  <ShieldAlert size={15} />
                  Confirm: {pendingConfirmation.description}
                </span>
                <div className="confirmation-actions">
                  <button
                    type="button"
                    className="btn btn-green"
                    onClick={() => handleConfirmAction(true)}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleConfirmAction(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="controls-dock">
            <div className="controls-row">
              <button
                type="button"
                className={`btn btn-mic ${status === 'listening' ? 'active' : ''}`}
                onClick={() => void startPushToTalk()}
                aria-pressed={status === 'listening'}
                aria-label={
                  status === 'listening'
                    ? 'Stop listening'
                    : 'Push to talk microphone'
                }
              >
                {status === 'listening' ? (
                  <MicOff size={17} />
                ) : (
                  <Mic size={17} />
                )}
                <span>
                  {status === 'listening'
                    ? 'Listening…'
                    : speechSupported
                      ? 'Push to Talk'
                      : 'Voice Unavailable'}
                </span>
              </button>

              <button
                type="button"
                className={`btn ${wakeWordEnabled ? 'btn-mic active' : ''}`}
                onClick={() => setWakeWordEnabled((v) => !v)}
                aria-pressed={wakeWordEnabled}
                aria-label="Toggle Hey Jarvis wake phrase"
                title='Listen for "Hey Jarvis"'
              >
                <Radio size={15} />
                <span>Hey Jarvis {wakeWordEnabled ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                className={`btn btn-icon ${muted ? 'muted' : ''}`}
                onClick={() => {
                  setMuted((m) => !m);
                  if (!muted && audioRef.current) {
                    audioRef.current.pause();
                  }
                }}
                aria-pressed={muted}
                aria-label={muted ? 'Unmute assistant voice' : 'Mute assistant voice'}
                title={muted ? 'Unmute' : 'Mute'}
              >
                {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>

              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open settings"
                title="Settings"
              >
                <Settings size={17} />
              </button>
            </div>

            <form
              className="command-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (!inputText.trim() || status === 'processing') return;
                const msg = inputText;
                setInputText('');
                void sendMessage(msg);
              }}
            >
              <input
                type="text"
                className="command-input"
                placeholder='Ask Jarvis anything or say "Hey Jarvis"...'
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                aria-label="Command input"
              />
              <button
                type="submit"
                className="btn"
                disabled={!inputText.trim() || status === 'processing'}
                aria-label="Send command"
              >
                <Send size={15} />
                <span>Send</span>
              </button>
            </form>
          </div>
        </section>

        {/* Right Panel Column */}
        <div className="panel-column">
          {rightPanels.map((id) => {
            const globalIdx = visiblePanels.indexOf(id);
            return (
              <InfoPanel
                key={id}
                id={id}
                canMoveUp={globalIdx > 0}
                canMoveDown={globalIdx < visiblePanels.length - 1}
                onMove={handleMovePanel}
                onHide={handleHidePanel}
                reminders={state.reminders}
                calendar={state.calendar}
                devices={state.devices}
                activity={state.activity}
                factsCount={state.facts.length}
                onToggleReminder={handleToggleReminder}
                onAddReminder={handleAddReminder}
                onToggleDevice={handleToggleDevice}
              />
            );
          })}
        </div>
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        allPanels={panelOrder}
        hiddenPanels={hiddenPanels}
        onTogglePanel={handleTogglePanel}
        onResetLayout={() => {
          setPanelOrder(DEFAULT_PANEL_ORDER);
          setHiddenPanels([]);
        }}
        wakeWordEnabled={wakeWordEnabled}
        onToggleWakeWord={() => setWakeWordEnabled((v) => !v)}
        reducedMotion={reducedMotion}
        onToggleReducedMotion={() => setReducedMotion((v) => !v)}
        staticMode={staticMode}
        onToggleStaticMode={() => setStaticMode((v) => !v)}
        facts={state.facts}
        onAddFact={async (key, value) => {
          const res = await fetch('/api/memory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'add_fact',
              fact: { key, value, category: 'manual' },
            }),
          });
          if (res.ok) persistState((await res.json()) as JarvisState);
        }}
        onDeleteFact={async (factId) => {
          const res = await fetch('/api/memory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete_fact', factId }),
          });
          if (res.ok) persistState((await res.json()) as JarvisState);
        }}
        onClearFacts={async () => {
          const res = await fetch('/api/memory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'clear_facts' }),
          });
          if (res.ok) persistState((await res.json()) as JarvisState);
        }}
      />
    </div>
  );
}
