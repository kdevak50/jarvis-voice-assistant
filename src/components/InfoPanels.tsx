'use client';

import React, { useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  EyeOff,
  Cloud,
  Calendar,
  CheckSquare,
  Square,
  Cpu,
  Activity,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import type {
  ActivityEntry,
  CalendarEvent,
  DeviceItem,
  PanelId,
  ReminderItem,
} from '@/lib/types';

interface PanelWrapperProps {
  id: PanelId;
  title: string;
  icon: React.ReactNode;
  badge?: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (id: PanelId, dir: -1 | 1) => void;
  onHide: (id: PanelId) => void;
  children: React.ReactNode;
}

function PanelWrapper({
  id,
  title,
  icon,
  badge,
  canMoveUp,
  canMoveDown,
  onMove,
  onHide,
  children,
}: PanelWrapperProps) {
  return (
    <section
      className="info-panel"
      aria-labelledby={`panel-heading-${id}`}
      data-panel={id}
    >
      <div className="panel-header">
        <div className="panel-title-wrap">
          {icon}
          <h2 id={`panel-heading-${id}`} className="panel-title">
            {title}
          </h2>
          {badge && <span className="sample-badge">{badge}</span>}
        </div>
        <div className="panel-actions">
          <button
            type="button"
            className="panel-mini-btn"
            onClick={() => onMove(id, -1)}
            disabled={!canMoveUp}
            aria-label={`Move ${title} panel up`}
            title="Move up"
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            className="panel-mini-btn"
            onClick={() => onMove(id, 1)}
            disabled={!canMoveDown}
            aria-label={`Move ${title} panel down`}
            title="Move down"
          >
            <ArrowDown size={13} />
          </button>
          <button
            type="button"
            className="panel-mini-btn"
            onClick={() => onHide(id)}
            aria-label={`Hide ${title} panel`}
            title="Hide panel"
          >
            <EyeOff size={13} />
          </button>
        </div>
      </div>
      {children}
    </section>
  );
}

interface RenderPanelProps {
  id: PanelId;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (id: PanelId, dir: -1 | 1) => void;
  onHide: (id: PanelId) => void;
  reminders: ReminderItem[];
  calendar: CalendarEvent[];
  devices: DeviceItem[];
  activity: ActivityEntry[];
  factsCount: number;
  onToggleReminder: (id: string) => void;
  onAddReminder: (title: string) => void;
  onToggleDevice: (device: DeviceItem) => void;
}

export function InfoPanel({
  id,
  canMoveUp,
  canMoveDown,
  onMove,
  onHide,
  reminders,
  calendar,
  devices,
  activity,
  factsCount,
  onToggleReminder,
  onAddReminder,
  onToggleDevice,
}: RenderPanelProps) {
  const [newReminder, setNewReminder] = useState('');

  if (id === 'weather') {
    return (
      <PanelWrapper
        id="weather"
        title="Weather"
        icon={<Cloud size={15} color="#22d3ee" />}
        badge="Sample"
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMove={onMove}
        onHide={onHide}
      >
        <div className="weather-main">
          <div>
            <div className="weather-temp">19°C</div>
            <div className="panel-row-sub">Local Sector (Placeholder)</div>
          </div>
          <div className="weather-cond">Partly Cloudy</div>
        </div>
        <div className="weather-meta">
          <div className="weather-stat">Humidity 54%</div>
          <div className="weather-stat">Wind 12 km/h</div>
          <div className="weather-stat">H 22° / L 14°</div>
        </div>
      </PanelWrapper>
    );
  }

  if (id === 'calendar') {
    return (
      <PanelWrapper
        id="calendar"
        title="Calendar"
        icon={<Calendar size={15} color="#3b82f6" />}
        badge={calendar.some((c) => c.isSample) ? 'Sample' : undefined}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMove={onMove}
        onHide={onHide}
      >
        <div className="panel-list">
          {calendar.length === 0 ? (
            <div className="panel-row-sub">No scheduled events.</div>
          ) : (
            calendar.slice(0, 4).map((ev) => (
              <div key={ev.id} className="panel-row">
                <div className="panel-row-main">
                  <span className="panel-row-title">{ev.title}</span>
                  <span className="panel-row-sub">
                    {ev.time}
                    {ev.location ? ` · ${ev.location}` : ''}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </PanelWrapper>
    );
  }

  if (id === 'reminders') {
    return (
      <PanelWrapper
        id="reminders"
        title="Reminders"
        icon={<CheckSquare size={15} color="#22d3ee" />}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMove={onMove}
        onHide={onHide}
      >
        <div className="panel-list">
          {reminders.slice(0, 5).map((rem) => (
            <div key={rem.id} className="panel-row">
              <button
                type="button"
                className="reminder-btn"
                onClick={() => onToggleReminder(rem.id)}
                aria-label={`Mark "${rem.title}" as ${rem.completed ? 'incomplete' : 'complete'}`}
              >
                {rem.completed ? (
                  <CheckSquare size={15} color="#10b981" />
                ) : (
                  <Square size={15} color="#94a3b8" />
                )}
                <div className="panel-row-main">
                  <span
                    className={`panel-row-title ${rem.completed ? 'reminder-done' : ''}`}
                  >
                    {rem.title}
                  </span>
                  {(rem.due || rem.isSample) && (
                    <span className="panel-row-sub">
                      {rem.due || ''}
                      {rem.isSample ? ' · Sample' : ''}
                    </span>
                  )}
                </div>
              </button>
            </div>
          ))}
          <form
            className="command-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newReminder.trim()) return;
              onAddReminder(newReminder.trim());
              setNewReminder('');
            }}
          >
            <input
              type="text"
              className="command-input"
              placeholder="Add reminder..."
              value={newReminder}
              onChange={(e) => setNewReminder(e.target.value)}
              aria-label="New reminder title"
            />
            <button
              type="submit"
              className="btn btn-icon"
              aria-label="Add reminder"
            >
              <Plus size={15} />
            </button>
          </form>
        </div>
      </PanelWrapper>
    );
  }

  if (id === 'devices') {
    return (
      <PanelWrapper
        id="devices"
        title="Connected Devices"
        icon={<Cpu size={15} color="#3b82f6" />}
        badge="Simulated"
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMove={onMove}
        onHide={onHide}
      >
        <div className="panel-list">
          {devices.map((dev) => (
            <div key={dev.id} className="panel-row">
              <div className="panel-row-main">
                <span className="panel-row-title">
                  {dev.name}{' '}
                  {dev.consequential && (
                    <ShieldAlert
                      size={12}
                      color="#f59e0b"
                      style={{ display: 'inline', verticalAlign: 'middle' }}
                    />
                  )}
                </span>
                <span className="panel-row-sub">{dev.room}</span>
              </div>
              <button
                type="button"
                className={`device-pill ${
                  dev.type === 'security' && dev.active
                    ? 'secured'
                    : dev.active
                      ? 'on'
                      : ''
                }`}
                onClick={() => onToggleDevice(dev)}
                aria-label={`Toggle ${dev.name}, currently ${dev.state}`}
              >
                {dev.state}
              </button>
            </div>
          ))}
        </div>
      </PanelWrapper>
    );
  }

  return (
    <PanelWrapper
      id="activity"
      title="Recent Activity"
      icon={<Activity size={15} color="#22d3ee" />}
      badge={`${factsCount} facts`}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
      onMove={onMove}
      onHide={onHide}
    >
      <div className="panel-list">
        {activity
          .slice(-4)
          .reverse()
          .map((item) => (
            <div key={item.id} className="panel-row">
              <div className="panel-row-main">
                <span className="panel-row-title">{item.text}</span>
                <span className="panel-row-sub">
                  {item.role}
                  {item.toolUsed ? ` · ${item.toolUsed}` : ''}
                </span>
              </div>
            </div>
          ))}
      </div>
    </PanelWrapper>
  );
}
