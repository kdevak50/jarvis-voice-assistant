'use client';

import React, { useEffect, useRef } from 'react';
import type { AssistantStatus } from '@/lib/types';

interface VoiceVisualizerProps {
  status: AssistantStatus;
  audioLevel: number;
  reducedMotion: boolean;
  staticMode: boolean;
}

const STATUS_LABELS: Record<AssistantStatus, string> = {
  standby: 'Standby',
  listening: 'Listening',
  processing: 'Processing',
  speaking: 'Speaking',
  confirmed: 'Confirmed',
};

export function VoiceVisualizer({
  status,
  audioLevel,
  reducedMotion,
  staticMode,
}: VoiceVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusRef = useRef(status);
  const levelRef = useRef(audioLevel);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    levelRef.current = audioLevel;
  }, [audioLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const size = 320;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let phase = 0;
    let smoothLevel = 0;

    const drawFrame = (animate: boolean) => {
      const curStatus = statusRef.current;
      const targetLevel =
        curStatus === 'listening' || curStatus === 'speaking'
          ? levelRef.current
          : 0;
      smoothLevel += (targetLevel - smoothLevel) * 0.18;

      if (animate) {
        const speed =
          curStatus === 'processing'
            ? 0.045
            : curStatus === 'speaking'
              ? 0.028
              : curStatus === 'listening'
                ? 0.022
                : 0.008;
        phase += speed;
      }

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;

      const isConfirmed = curStatus === 'confirmed';
      const primaryRgb = isConfirmed ? '16, 185, 129' : '34, 211, 238';
      const secondaryRgb = isConfirmed ? '52, 211, 153' : '59, 130, 246';

      // Soft inner core glow
      const coreRadius =
        42 +
        (curStatus === 'speaking' || curStatus === 'listening'
          ? smoothLevel * 22
          : Math.sin(phase * 1.5) * 2.5);

      const coreGrad = ctx.createRadialGradient(
        cx,
        cy,
        4,
        cx,
        cy,
        coreRadius * 1.8
      );
      coreGrad.addColorStop(0, `rgba(${primaryRgb}, 0.36)`);
      coreGrad.addColorStop(0.55, `rgba(${secondaryRgb}, 0.12)`);
      coreGrad.addColorStop(1, 'rgba(4, 7, 14, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius * 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Core circle
      ctx.beginPath();
      ctx.arc(cx, cy, 34 + smoothLevel * 8, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${primaryRgb}, 0.65)`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Thin concentric rings
      const rings = [64, 92, 120, 142];
      rings.forEach((baseR, idx) => {
        const pulse =
          curStatus === 'listening' || curStatus === 'speaking'
            ? smoothLevel * (6 + idx * 3.5)
            : curStatus === 'standby'
              ? Math.sin(phase + idx * 0.9) * 1.5
              : 0;

        const r = baseR + pulse;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        const alpha =
          idx === 0
            ? 0.45
            : idx === 1
              ? 0.28
              : idx === 2
                ? 0.18
                : 0.11;
        ctx.strokeStyle = `rgba(${idx % 2 === 0 ? primaryRgb : secondaryRgb}, ${alpha})`;
        ctx.lineWidth = idx === 1 ? 1.2 : 1;
        ctx.stroke();
      });

      // Processing rotating arc / travelling light
      if (curStatus === 'processing') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 92, phase * 1.4, phase * 1.4 + Math.PI * 0.65);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(
          cx,
          cy,
          120,
          -phase * 1.1,
          -phase * 1.1 + Math.PI * 0.45
        );
        ctx.strokeStyle = 'rgba(96, 165, 250, 0.7)';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }

      // Orbiting points
      const orbits = [
        { radius: 92, speed: 0.8, size: 2.6, offset: 0 },
        { radius: 120, speed: -0.55, size: 2.2, offset: 2.1 },
        { radius: 142, speed: 0.35, size: 1.8, offset: 4.2 },
      ];

      orbits.forEach((orb) => {
        const angle = orb.offset + phase * orb.speed;
        const ox = cx + Math.cos(angle) * orb.radius;
        const oy = cy + Math.sin(angle) * orb.radius;

        ctx.beginPath();
        ctx.arc(ox, oy, orb.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${primaryRgb}, 0.85)`;
        ctx.fill();
      });
    };

    const isStatic = staticMode || reducedMotion;

    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      drawFrame(!isStatic);
      if (!isStatic) {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (isStatic) {
      drawFrame(false);
    } else {
      rafId = requestAnimationFrame(tick);
    }

    const handleVisibility = () => {
      if (!document.hidden && isStatic) {
        drawFrame(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [reducedMotion, staticMode, status, audioLevel]);

  if (staticMode) {
    return (
      <div
        className="visualizer-wrap"
        role="img"
        aria-label={`Jarvis voice visualizer, status: ${STATUS_LABELS[status]}`}
      >
        <svg
          viewBox="0 0 320 320"
          className="visualizer-canvas"
          aria-hidden="true"
        >
          <circle
            cx="160"
            cy="160"
            r="140"
            fill="none"
            stroke="rgba(59,130,246,0.16)"
            strokeWidth="1"
          />
          <circle
            cx="160"
            cy="160"
            r="112"
            fill="none"
            stroke="rgba(34,211,238,0.24)"
            strokeWidth="1"
          />
          <circle
            cx="160"
            cy="160"
            r="82"
            fill="none"
            stroke="rgba(59,130,246,0.34)"
            strokeWidth="1.2"
          />
          <circle
            cx="160"
            cy="160"
            r="44"
            fill="rgba(34,211,238,0.08)"
            stroke={
              status === 'confirmed'
                ? 'rgba(16,185,129,0.75)'
                : 'rgba(34,211,238,0.65)'
            }
            strokeWidth="1.6"
          />
        </svg>
        <div className="visualizer-core-label">
          <span className="visualizer-state-text">{STATUS_LABELS[status]}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="visualizer-wrap"
      role="img"
      aria-label={`Jarvis voice visualizer, status: ${STATUS_LABELS[status]}`}
    >
      <canvas ref={canvasRef} className="visualizer-canvas" />
      <div className="visualizer-core-label">
        <span className="visualizer-state-text">{STATUS_LABELS[status]}</span>
      </div>
    </div>
  );
}
