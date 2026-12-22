'use client';

import React, { useEffect, useState } from 'react';
import { X, RotateCcw, Trash2, Plus } from 'lucide-react';
import type { MemoryFact, PanelId } from '@/lib/types';

const PANEL_LABELS: Record<PanelId, string> = {
  weather: 'Weather (Sample)',
  calendar: 'Calendar',
  reminders: 'Reminders',
  devices: 'Connected Devices (Simulated)',
  activity: 'Recent Activity',
};

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  allPanels: PanelId[];
  hiddenPanels: PanelId[];
  onTogglePanel: (id: PanelId) => void;
  onResetLayout: () => void;
  wakeWordEnabled: boolean;
  onToggleWakeWord: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  staticMode: boolean;
  onToggleStaticMode: () => void;
  facts: MemoryFact[];
  onAddFact: (key: string, value: string) => void;
  onDeleteFact: (id: string) => void;
  onClearFacts: () => void;
}

export function SettingsModal({
  open,
  onClose,
  allPanels,
  hiddenPanels,
  onTogglePanel,
  onResetLayout,
  wakeWordEnabled,
  onToggleWakeWord,
  reducedMotion,
  onToggleReducedMotion,
  staticMode,
  onToggleStaticMode,
  facts,
  onAddFact,
  onDeleteFact,
  onClearFacts,
}: SettingsModalProps) {
  const [factKey, setFactKey] = useState('');
  const [factVal, setFactVal] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <div className="modal-header">
          <h2 id="settings-title" className="modal-title">
            Jarvis Configuration
          </h2>
          <button
            type="button"
            className="btn btn-icon"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={16} />
          </button>
        </div>

        <div className="setting-group">
          <div className="setting-group-title">Voice &amp; Motion</div>
          <div className="setting-row">
            <span>Wake Phrase (&ldquo;Hey Jarvis&rdquo;)</span>
            <button
              type="button"
              role="switch"
              aria-checked={wakeWordEnabled}
              className="toggle-switch"
              onClick={onToggleWakeWord}
              aria-label="Toggle Hey Jarvis wake phrase"
            >
              <span className="toggle-thumb" />
            </button>
          </div>
          <div className="setting-row">
            <span>Reduced Motion</span>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              className="toggle-switch"
              onClick={onToggleReducedMotion}
              aria-label="Toggle reduced motion"
            >
              <span className="toggle-thumb" />
            </button>
          </div>
          <div className="setting-row">
            <span>Static Visualizer Alternative</span>
            <button
              type="button"
              role="switch"
              aria-checked={staticMode}
              className="toggle-switch"
              onClick={onToggleStaticMode}
              aria-label="Toggle static visualizer"
            >
              <span className="toggle-thumb" />
            </button>
          </div>
        </div>

        <div className="setting-group">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span className="setting-group-title">Dashboard Panels</span>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: '0.75rem' }}
              onClick={onResetLayout}
            >
              <RotateCcw size={13} /> Reset Order
            </button>
          </div>
          {allPanels.map((id) => {
            const visible = !hiddenPanels.includes(id);
            return (
              <div key={id} className="setting-row">
                <span>{PANEL_LABELS[id]}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={visible}
                  className="toggle-switch"
                  onClick={() => onTogglePanel(id)}
                  aria-label={`Toggle ${PANEL_LABELS[id]} visibility`}
                >
                  <span className="toggle-thumb" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="setting-group">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span className="setting-group-title">
              Long-Term Memory ({facts.length})
            </span>
            {facts.length > 0 && (
              <button
                type="button"
                className="btn btn-amber"
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                onClick={onClearFacts}
              >
                <Trash2 size={13} /> Clear All
              </button>
            )}
          </div>

          <form
            className="command-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!factKey.trim() || !factVal.trim()) return;
              onAddFact(factKey.trim(), factVal.trim());
              setFactKey('');
              setFactVal('');
            }}
          >
            <input
              type="text"
              className="command-input"
              placeholder="Key (e.g. city)"
              value={factKey}
              onChange={(e) => setFactKey(e.target.value)}
              aria-label="Memory fact key"
            />
            <input
              type="text"
              className="command-input"
              placeholder="Value (e.g. London)"
              value={factVal}
              onChange={(e) => setFactVal(e.target.value)}
              aria-label="Memory fact value"
            />
            <button
              type="submit"
              className="btn btn-icon"
              aria-label="Save memory fact"
            >
              <Plus size={15} />
            </button>
          </form>

          {facts.length === 0 ? (
            <div className="panel-row-sub">
              No personal facts stored yet. Tell Jarvis something to remember.
            </div>
          ) : (
            facts.map((fact) => (
              <div key={fact.id} className="panel-row">
                <div className="panel-row-main">
                  <span className="panel-row-title">{fact.key}</span>
                  <span className="panel-row-sub">{fact.value}</span>
                </div>
                <button
                  type="button"
                  className="panel-mini-btn"
                  onClick={() => onDeleteFact(fact.id)}
                  aria-label={`Delete fact ${fact.key}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
