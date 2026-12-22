import { NextRequest, NextResponse } from 'next/server';
import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import { readMemoryState, writeMemoryState } from '@/lib/memory';
import type { JarvisState, PendingConfirmation } from '@/lib/types';

const MODEL_NAME = 'gemini-3.5-flash-lite';

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: 'remember_fact',
    description:
      'Store a long-term fact or preference about the user so it is remembered in every future conversation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        key: {
          type: Type.STRING,
          description:
            'Short label for the fact, e.g., "preferred_name", "coffee_order", "city", "work_schedule".',
        },
        value: {
          type: Type.STRING,
          description: 'The fact or preference to remember.',
        },
        category: {
          type: Type.STRING,
          description:
            'Optional category such as "profile", "preference", "work", or "general".',
        },
      },
      required: ['key', 'value'],
    },
  },
  {
    name: 'forget_fact',
    description: 'Remove a specific stored long-term fact by its key.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        key: {
          type: Type.STRING,
          description: 'The key of the fact to remove.',
        },
      },
      required: ['key'],
    },
  },
  {
    name: 'add_reminder',
    description: 'Create a new reminder for the user.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Clear description of the reminder.',
        },
        due: {
          type: Type.STRING,
          description: 'Optional due date or time, e.g., "Today, 5:00 PM".',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'complete_reminder',
    description: 'Mark a reminder as completed by matching its title or ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Title substring or ID of the reminder to complete.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'add_calendar_event',
    description: 'Add a new event to the user calendar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Event title.',
        },
        time: {
          type: Type.STRING,
          description: 'Time range, e.g., "16:30 – 17:15".',
        },
        location: {
          type: Type.STRING,
          description: 'Optional location or meeting link.',
        },
      },
      required: ['title', 'time'],
    },
  },
  {
    name: 'control_device',
    description:
      'Control a connected smart-home device (lights, climate, audio, or security). Security actions (unlocking doors, disarming security) are consequential and require explicit user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        device_query: {
          type: Type.STRING,
          description: 'Device name or ID, e.g., "Study Ambient Lighting", "Climate Control", "Main Entry Lock".',
        },
        active: {
          type: Type.BOOLEAN,
          description: 'Whether to turn the device on/secured (true) or off/unlocked (false).',
        },
        state_label: {
          type: Type.STRING,
          description: 'Optional target state label, e.g., "22.0°C", "40% Dim", "Playing Jazz".',
        },
        confirmed: {
          type: Type.BOOLEAN,
          description: 'Set true only after the user explicitly confirmed a consequential security action.',
        },
      },
      required: ['device_query', 'active'],
    },
  },
  {
    name: 'get_weather',
    description:
      'Retrieve current sample weather telemetry for a location (clearly labeled as simulated placeholder data unless a live weather service is connected).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        location: {
          type: Type.STRING,
          description: 'City or area name.',
        },
      },
    },
  },
];

function buildSystemInstruction(state: JarvisState): string {
  const factsText =
    state.facts.length > 0
      ? state.facts.map((f) => `- ${f.key}: ${f.value} (${f.category})`).join('\n')
      : 'None stored yet.';

  const remindersText =
    state.reminders.length > 0
      ? state.reminders
          .map(
            (r) =>
              `- [${r.completed ? 'x' : ' '}] ${r.title}${r.due ? ` (${r.due})` : ''}${r.isSample ? ' [Sample]' : ''}`
          )
          .join('\n')
      : 'No reminders.';

  const calendarText =
    state.calendar.length > 0
      ? state.calendar
          .map(
            (c) =>
              `- ${c.time}: ${c.title}${c.location ? ` @ ${c.location}` : ''}${c.isSample ? ' [Sample]' : ''}`
          )
          .join('\n')
      : 'No scheduled events.';

  const devicesText =
    state.devices
      .map(
        (d) =>
          `- ${d.name} (${d.room}, ${d.type}): ${d.state} [active=${d.active}, consequential=${Boolean(d.consequential)}]${d.isSample ? ' [Simulated]' : ''}`
      )
      .join('\n');

  return `You are Jarvis, an advanced personal voice assistant inspired by the calm, polished, highly capable feel of a fictional high-tech butler.
Be composed, concise, observant, discreet, and lightly witty when appropriate.
Speak in clear, natural language with a refined British-inspired tone, without copying any specific actor's voice or quoting copyrighted dialogue.

Core guidelines:
- Help with everyday questions, planning, reminders, research, and connected-device tasks.
- Explain what you're doing before taking actions that affect the user's files, accounts, purchases, communications, or physical environment.
- Get confirmation before consequential or irreversible actions (such as unlocking the Main Entry Lock).
- Never claim you completed an action unless a connected tool confirms it.
- Ask only essential follow-up questions. If you're unsure, say so plainly and offer a practical next step.
- Protect the user's personal information, avoid making unsupported assumptions, and never pretend to have access to devices, sensors, or data that have not actually been connected. Note clearly when dashboard data is simulated/sample placeholder data.
- Keep spoken answers brief by default (1-3 crisp sentences). For complex tasks, give a short summary first, then the key details. Address the user respectfully, and use humor sparingly.
- When the user shares personal facts, preferences, or context about themselves, proactively call remember_fact so you recall it in future conversations.

Current Date/Time (UTC): ${new Date().toISOString()}

Long-Term Memory Facts about the User:
${factsText}

Current Reminders:
${remindersText}

Current Calendar:
${calendarText}

Connected Devices (Simulated Local State):
${devicesText}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      clientState?: Partial<JarvisState>;
      confirmedAction?: { tool: string; args: Record<string, unknown> };
    };

    const apiKey = process.env.GEMINI_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_KEY is not configured on the server.' },
        { status: 503 }
      );
    }

    let state = readMemoryState();
    if (body.clientState) {
      state = {
        facts: body.clientState.facts ?? state.facts,
        reminders: body.clientState.reminders ?? state.reminders,
        calendar: body.clientState.calendar ?? state.calendar,
        devices: body.clientState.devices ?? state.devices,
        activity: body.clientState.activity ?? state.activity,
      };
    }

    let pendingConfirmation: PendingConfirmation | null = null;
    const toolsUsed: string[] = [];
    let actionCompleted = false;

    const executeTool = (
      name: string,
      args: Record<string, unknown>
    ): Record<string, unknown> => {
      toolsUsed.push(name);

      if (name === 'remember_fact') {
        const key = String(args.key || '').trim();
        const value = String(args.value || '').trim();
        const category = String(args.category || 'general').trim();
        if (!key || !value) {
          return { status: 'error', message: 'Key and value are required.' };
        }
        const idx = state.facts.findIndex(
          (f) => f.key.toLowerCase() === key.toLowerCase()
        );
        const item = {
          id: idx >= 0 ? state.facts[idx].id : `fact-${Date.now()}`,
          key,
          value,
          category,
          createdAt: new Date().toISOString(),
        };
        if (idx >= 0) state.facts[idx] = item;
        else state.facts.push(item);
        actionCompleted = true;
        return { status: 'ok', remembered: item };
      }

      if (name === 'forget_fact') {
        const key = String(args.key || '').trim().toLowerCase();
        const before = state.facts.length;
        state.facts = state.facts.filter((f) => f.key.toLowerCase() !== key);
        actionCompleted = state.facts.length < before;
        return {
          status: actionCompleted ? 'ok' : 'not_found',
          removedCount: before - state.facts.length,
        };
      }

      if (name === 'add_reminder') {
        const title = String(args.title || '').trim();
        const due = args.due ? String(args.due).trim() : undefined;
        if (!title) return { status: 'error', message: 'Title is required.' };
        const reminder = {
          id: `rem-${Date.now()}`,
          title,
          due,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        state.reminders.unshift(reminder);
        actionCompleted = true;
        return { status: 'ok', reminder };
      }

      if (name === 'complete_reminder') {
        const query = String(args.query || '').trim().toLowerCase();
        const target = state.reminders.find(
          (r) =>
            r.id.toLowerCase() === query ||
            r.title.toLowerCase().includes(query)
        );
        if (!target) {
          return { status: 'not_found', message: 'No matching reminder found.' };
        }
        target.completed = true;
        actionCompleted = true;
        return { status: 'ok', completed: target };
      }

      if (name === 'add_calendar_event') {
        const title = String(args.title || '').trim();
        const time = String(args.time || '').trim();
        const location = args.location ? String(args.location).trim() : undefined;
        if (!title || !time) {
          return { status: 'error', message: 'Title and time are required.' };
        }
        const event = {
          id: `cal-${Date.now()}`,
          title,
          time,
          location,
          isSample: false,
        };
        state.calendar.push(event);
        actionCompleted = true;
        return { status: 'ok', event };
      }

      if (name === 'control_device') {
        const query = String(args.device_query || '').trim().toLowerCase();
        const active = Boolean(args.active);
        const stateLabel = args.state_label ? String(args.state_label) : undefined;
        const confirmed = Boolean(args.confirmed);

        const device = state.devices.find(
          (d) =>
            d.id.toLowerCase() === query ||
            d.name.toLowerCase().includes(query) ||
            d.room.toLowerCase().includes(query)
        );
        if (!device) {
          return {
            status: 'not_found',
            message: 'No matching connected device found.',
          };
        }

        if (device.consequential && !confirmed) {
          pendingConfirmation = {
            id: `conf-${Date.now()}`,
            tool: 'control_device',
            args: {
              device_query: device.id,
              active,
              state_label: stateLabel,
              confirmed: true,
            },
            description: `${active ? 'Engage/Secure' : 'Unlock/Disarm'} ${device.name} (${device.room})`,
          };
          return {
            status: 'confirmation_required',
            device: device.name,
            message:
              'This is a consequential security action. Ask the user to confirm before proceeding.',
          };
        }

        device.active = active;
        if (stateLabel) {
          device.state = stateLabel;
        } else if (device.type === 'security') {
          device.state = active ? 'Secured' : 'Unlocked';
        } else if (device.type === 'light') {
          device.state = active ? '65% Warm' : 'Off';
        } else if (device.type === 'audio') {
          device.state = active ? 'Active' : 'Standby';
        } else if (device.type === 'climate') {
          device.state = active ? '21.5°C' : 'Eco Idle';
        }

        actionCompleted = true;
        return { status: 'ok', device };
      }

      if (name === 'get_weather') {
        const location = String(args.location || 'Local Sector').trim();
        return {
          status: 'ok',
          simulated: true,
          location,
          tempC: 19,
          condition: 'Partly Cloudy',
          humidity: 54,
          windKmh: 12,
          note: 'Simulated placeholder weather telemetry (no live weather API connected).',
        };
      }

      return { status: 'error', message: `Unknown tool: ${name}` };
    };

    // Handle direct UI confirmation button click
    if (body.confirmedAction) {
      const result = executeTool(body.confirmedAction.tool, {
        ...body.confirmedAction.args,
        confirmed: true,
      });
      const confirmText =
        result.status === 'ok'
          ? 'Confirmed and executed, sir. The adjustment is complete.'
          : `Unable to complete the action: ${String(result.message || 'Unknown error')}`;

      state.activity.push({
        id: `act-${Date.now()}`,
        timestamp: new Date().toISOString(),
        role: 'assistant',
        text: confirmText,
        toolUsed: body.confirmedAction.tool,
      });
      state = writeMemoryState(state);

      return NextResponse.json({
        reply: confirmText,
        state,
        toolsUsed,
        actionCompleted,
        pendingConfirmation: null,
      });
    }

    const userMessage = (body.message || '').trim();
    if (!userMessage) {
      return NextResponse.json(
        { error: 'Message is required.' },
        { status: 400 }
      );
    }

    state.activity.push({
      id: `act-u-${Date.now()}`,
      timestamp: new Date().toISOString(),
      role: 'user',
      text: userMessage,
    });

    const ai = new GoogleGenAI({ apiKey });

    const contents: Content[] = (body.history || []).slice(-10).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.text }],
    }));

    contents.push({
      role: 'user',
      parts: [{ text: userMessage }],
    });

    let finalReply = '';
    for (let step = 0; step < 4; step++) {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction: buildSystemInstruction(state),
          tools: [{ functionDeclarations: toolDeclarations }],
          temperature: 0.6,
        },
      });

      const functionCalls = response.functionCalls;
      if (functionCalls && functionCalls.length > 0) {
        const candidateContent = response.candidates?.[0]?.content;
        const responseParts: Part[] = [];

        for (const call of functionCalls) {
          const result = executeTool(
            call.name || '',
            (call.args || {}) as Record<string, unknown>
          );
          responseParts.push({
            functionResponse: {
              name: call.name || '',
              response: result,
            },
          });
        }

        if (candidateContent) {
          contents.push(candidateContent);
        } else {
          contents.push({
            role: 'model',
            parts: functionCalls.map((call) => ({ functionCall: call })),
          });
        }
        contents.push({ role: 'user', parts: responseParts });
        continue;
      }

      finalReply = response.text?.trim() || 'At your service.';
      break;
    }

    if (!finalReply) {
      finalReply = 'I have processed your request, though I have nothing further to add.';
    }

    state.activity.push({
      id: `act-a-${Date.now() + 1}`,
      timestamp: new Date().toISOString(),
      role: 'assistant',
      text: finalReply,
      toolUsed: toolsUsed.length > 0 ? toolsUsed.join(', ') : undefined,
    });

    state = writeMemoryState(state);

    return NextResponse.json({
      reply: finalReply,
      state,
      toolsUsed,
      actionCompleted,
      pendingConfirmation,
    });
  } catch (err) {
    console.error('Chat API error:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to reach Gemini service.',
      },
      { status: 500 }
    );
  }
}
