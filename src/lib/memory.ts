import fs from 'fs';
import path from 'path';
import type { JarvisState } from './types';

const DATA_FILE = process.env.VERCEL
  ? '/tmp/jarvis-memory.json'
  : path.join(process.cwd(), '.data', 'jarvis-memory.json');

export function getDefaultState(): JarvisState {
  const now = new Date().toISOString();
  return {
    facts: [],
    reminders: [
      {
        id: 'rem-sample-1',
        title: 'Review quarterly architecture brief',
        due: 'Today, 4:00 PM',
        completed: false,
        isSample: true,
        createdAt: now,
      },
      {
        id: 'rem-sample-2',
        title: 'Confirm travel itinerary for Friday',
        due: 'Tomorrow, 9:30 AM',
        completed: false,
        isSample: true,
        createdAt: now,
      },
    ],
    calendar: [
      {
        id: 'cal-sample-1',
        title: 'Design Systems Sync',
        time: '10:30 – 11:15',
        location: 'Studio B / Video',
        isSample: true,
      },
      {
        id: 'cal-sample-2',
        title: 'Afternoon Focus Block',
        time: '14:00 – 16:00',
        location: 'Private Study',
        isSample: true,
      },
      {
        id: 'cal-sample-3',
        title: 'Evening Briefing',
        time: '18:30 – 19:00',
        location: 'Home Office',
        isSample: true,
      },
    ],
    devices: [
      {
        id: 'dev-lights-study',
        name: 'Study Ambient Lighting',
        room: 'Study',
        type: 'light',
        state: '65% Warm',
        active: true,
        isSample: true,
      },
      {
        id: 'dev-climate-main',
        name: 'Climate Control',
        room: 'Residence',
        type: 'climate',
        state: '21.5°C',
        active: true,
        isSample: true,
      },
      {
        id: 'dev-audio-lounge',
        name: 'Acoustic Array',
        room: 'Lounge',
        type: 'audio',
        state: 'Standby',
        active: false,
        isSample: true,
      },
      {
        id: 'dev-security-entry',
        name: 'Main Entry Lock',
        room: 'Foyer',
        type: 'security',
        state: 'Secured',
        active: true,
        consequential: true,
        isSample: true,
      },
    ],
    activity: [
      {
        id: 'act-init',
        timestamp: now,
        role: 'system',
        text: 'Jarvis systems initialized. Standing by.',
      },
    ],
  };
}

function ensureDir() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function readMemoryState(): JarvisState {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const initial = getDefaultState();
      writeMemoryState(initial);
      return initial;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<JarvisState>;
    const defaults = getDefaultState();
    return {
      facts: Array.isArray(parsed.facts) ? parsed.facts : defaults.facts,
      reminders: Array.isArray(parsed.reminders)
        ? parsed.reminders
        : defaults.reminders,
      calendar: Array.isArray(parsed.calendar)
        ? parsed.calendar
        : defaults.calendar,
      devices: Array.isArray(parsed.devices) ? parsed.devices : defaults.devices,
      activity: Array.isArray(parsed.activity)
        ? parsed.activity
        : defaults.activity,
    };
  } catch {
    return getDefaultState();
  }
}

export function writeMemoryState(state: JarvisState): JarvisState {
  try {
    ensureDir();
    const trimmed: JarvisState = {
      ...state,
      activity: state.activity.slice(-40),
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
    return trimmed;
  } catch {
    return state;
  }
}
