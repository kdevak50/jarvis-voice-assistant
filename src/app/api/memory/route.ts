import { NextRequest, NextResponse } from 'next/server';
import {
  getDefaultState,
  readMemoryState,
  writeMemoryState,
} from '@/lib/memory';
import type { JarvisState } from '@/lib/types';

export async function GET() {
  const state = readMemoryState();
  return NextResponse.json(state);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      state?: JarvisState;
      fact?: { key: string; value: string; category?: string };
      factId?: string;
      reminderId?: string;
      reminderTitle?: string;
      reminderDue?: string;
      deviceId?: string;
    };

    let current = readMemoryState();

    if (body.action === 'sync' && body.state) {
      current = writeMemoryState(body.state);
      return NextResponse.json(current);
    }

    if (body.action === 'add_fact' && body.fact?.key && body.fact?.value) {
      const existingIdx = current.facts.findIndex(
        (f) => f.key.toLowerCase() === body.fact!.key.toLowerCase()
      );
      const entry = {
        id:
          existingIdx >= 0
            ? current.facts[existingIdx].id
            : `fact-${Date.now()}`,
        key: body.fact.key.trim(),
        value: body.fact.value.trim(),
        category: body.fact.category?.trim() || 'general',
        createdAt: new Date().toISOString(),
      };
      if (existingIdx >= 0) {
        current.facts[existingIdx] = entry;
      } else {
        current.facts.push(entry);
      }
      current = writeMemoryState(current);
      return NextResponse.json(current);
    }

    if (body.action === 'delete_fact' && body.factId) {
      current.facts = current.facts.filter((f) => f.id !== body.factId);
      current = writeMemoryState(current);
      return NextResponse.json(current);
    }

    if (body.action === 'clear_facts') {
      current.facts = [];
      current = writeMemoryState(current);
      return NextResponse.json(current);
    }

    if (body.action === 'add_reminder' && body.reminderTitle) {
      current.reminders.unshift({
        id: `rem-${Date.now()}`,
        title: body.reminderTitle.trim(),
        due: body.reminderDue?.trim() || undefined,
        completed: false,
        createdAt: new Date().toISOString(),
      });
      current = writeMemoryState(current);
      return NextResponse.json(current);
    }

    if (body.action === 'toggle_reminder' && body.reminderId) {
      current.reminders = current.reminders.map((r) =>
        r.id === body.reminderId ? { ...r, completed: !r.completed } : r
      );
      current = writeMemoryState(current);
      return NextResponse.json(current);
    }

    if (body.action === 'delete_reminder' && body.reminderId) {
      current.reminders = current.reminders.filter(
        (r) => r.id !== body.reminderId
      );
      current = writeMemoryState(current);
      return NextResponse.json(current);
    }

    if (body.action === 'toggle_device' && body.deviceId) {
      current.devices = current.devices.map((d) => {
        if (d.id !== body.deviceId) return d;
        const nextActive = !d.active;
        let nextState = d.state;
        if (d.type === 'security') {
          nextState = nextActive ? 'Secured' : 'Unlocked';
        } else if (d.type === 'light') {
          nextState = nextActive ? '65% Warm' : 'Off';
        } else if (d.type === 'audio') {
          nextState = nextActive ? 'Active' : 'Standby';
        } else if (d.type === 'climate') {
          nextState = nextActive ? '21.5°C' : 'Eco Idle';
        }
        return { ...d, active: nextActive, state: nextState };
      });
      current = writeMemoryState(current);
      return NextResponse.json(current);
    }

    if (body.action === 'reset_all') {
      current = writeMemoryState(getDefaultState());
      return NextResponse.json(current);
    }

    return NextResponse.json(current);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Memory update failed' },
      { status: 500 }
    );
  }
}
