import React, { useEffect, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender } from 'remotion';
import { ensureSharedFontsReady } from '@studio-os/shared-fonts';
import type { QaGridProps } from './types.js';

export const GRID_COLS = 3;
export const GRID_WIDTH = 1920;
export const GRID_HEADER_H = 148;
export const GRID_TILE_H = 980;
export const GRID_GAP = 28;
export const GRID_PAD = 36;

export function calculateQaGridHeight(tileCount: number): number {
  const cols = Math.min(GRID_COLS, Math.max(1, tileCount));
  const rows = Math.max(1, Math.ceil(tileCount / cols));
  return GRID_PAD * 2 + GRID_HEADER_H + rows * GRID_TILE_H + Math.max(0, rows - 1) * GRID_GAP + GRID_GAP;
}

export const QaGrid: React.FC<QaGridProps> = ({
  orderId,
  brandId,
  divisionId,
  locale,
  direction,
  fps,
  width,
  height,
  tiles,
}) => {
  const [fontHandle] = useState(() => delayRender('Loading QA grid fonts'));

  useEffect(() => {
    let active = true;
    ensureSharedFontsReady()
      .catch(() => undefined)
      .finally(() => {
        if (active) continueRender(fontHandle);
      });
    return () => {
      active = false;
    };
  }, [fontHandle]);

  const cols = Math.min(GRID_COLS, Math.max(1, tiles.length));

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0A0E17',
        color: '#F8FAFC',
        padding: GRID_PAD,
        fontFamily: "'Plus Jakarta Sans', 'Cairo', system-ui, sans-serif",
        display: 'flex',
        flexDirection: 'column',
        gap: GRID_GAP,
      }}
    >
      <header
        style={{
          height: GRID_HEADER_H,
          padding: '22px 32px',
          borderRadius: 20,
          backgroundColor: '#131924',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span
            style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 16,
              color: '#38BDF8',
              fontWeight: 700,
            }}
          >
            STUDIO-OS · MOTION QA STILLS GRID ({width}×{height} @ {fps}fps)
          </span>
          <strong style={{ fontSize: 30, fontWeight: 800 }}>
            Order: {orderId} · Brand: {brandId}
            {divisionId ? `/${divisionId}` : ''}
          </strong>
        </div>
        <div
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 17,
            color: '#CBD5E1',
            textAlign: 'right',
            lineHeight: 1.6,
          }}
        >
          <div>
            locale={locale} · dir={direction.toUpperCase()}
          </div>
          <div>scenes={tiles.length} · midpoint captures</div>
        </div>
      </header>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gap: GRID_GAP,
        }}
      >
        {tiles.map((tile) => (
          <div
            key={`${tile.index}-${tile.id}`}
            style={{
              height: GRID_TILE_H,
              backgroundColor: '#131924',
              borderRadius: 20,
              border: '1px solid rgba(255, 255, 255, 0.1)',
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 16,
              }}
            >
              <span style={{ color: '#38BDF8', fontWeight: 700 }}>
                #{String(tile.index + 1).padStart(2, '0')} · {tile.id}
              </span>
              <span style={{ color: '#94A3B8' }}>{tile.type}</span>
            </div>

            <div
              style={{
                flex: 1,
                backgroundColor: '#070A10',
                borderRadius: 14,
                padding: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
              }}
            >
              <img
                src={tile.imageDataUri}
                alt={tile.id}
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  objectFit: 'contain',
                  borderRadius: 10,
                }}
              />
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: 15,
                color: '#CBD5E1',
              }}
            >
              <span>frame={tile.midpointFrame}</span>
              <span>t={tile.timestampSec}s</span>
            </div>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
