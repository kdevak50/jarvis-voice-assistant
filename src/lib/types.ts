export type AssistantStatus =
  | 'standby'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'confirmed';

export type PanelId =
  | 'weather'
  | 'calendar'
  | 'reminders'
  | 'devices'
  | 'activity';

export interface MemoryFact {
  id: string;
  key: string;
  value: string;
  category: string;
  createdAt: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  due?: string;
  completed: boolean;
  isSample?: boolean;
  createdAt: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  time: string;
  location?: string;
  isSample?: boolean;
}

export interface DeviceItem {
  id: string;
  name: string;
  room: string;
  type: 'light' | 'climate' | 'audio' | 'security';
  state: string;
  active: boolean;
  consequential?: boolean;
  isSample?: boolean;
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  toolUsed?: string;
}

export interface PendingConfirmation {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  description: string;
}

export interface JarvisState {
  facts: MemoryFact[];
  reminders: ReminderItem[];
  calendar: CalendarEvent[];
  devices: DeviceItem[];
  activity: ActivityEntry[];
}

export interface WeatherSnapshot {
  location: string;
  tempC: number;
  condition: string;
  humidity: number;
  windKmh: number;
  highC: number;
  lowC: number;
  isSample: boolean;
}
