import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { ResolvedMotionBrand } from '../types.js';
import { lerp, resolveEditorialSpring, type EditorialPhysicsTier } from './editorial-physics.js';
import { resolveEditorialPalette } from './editorial-tokens.js';

/**
 * EditorialTransitions
 * - IrisPortalTransition: radial portal expanding from a focal badge/dot (r 0 → 2200).
 * - OpticalDefocusMorph: 14-frame Gaussian defocus 0 → 10px → 0 with a hard cut at
 *   peak blur + subtle scale handoff (no crossfade → zero text ghosting).
 */

export interface IrisPortalTransitionProps {
  startFrame: number;
  durationInFrames?: number;
  focal?: { x: number; y: number };
  fromRadius?: number;
  toRadius?: number;
  /** Frames the focal badge dot pulses before the portal opens. */
  badgeLeadInFrames?: number;
  badgeRadius?: number;
  physics?: EditorialPhysicsTier;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
  /** Incoming scene revealed through the portal. */
  children: React.ReactNode;
}

export function computeIrisRadius(
  frame: number,
  fps: number,
  startFrame: number,
  durationInFrames = 36,
  fromRadius = 0,
  toRadius = 2200,
  tier: EditorialPhysicsTier = 'institutional'
): number {
  if (frame < startFrame) return fromRadius;
  const t = spring({
    frame: frame - startFrame,
    fps,
    config: resolveEditorialSpring(tier),
    durationInFrames: Math.max(1, durationInFrames),
  });
  return Math.max(0, lerp(fromRadius, toRadius, t));
}

export const IrisPortalTransition: React.FC<IrisPortalTransitionProps> = ({
  startFrame,
  durationInFrames = 36,
  focal = { x: 540, y: 960 },
  fromRadius = 0,
  toRadius = 2200,
  badgeLeadInFrames = 12,
  badgeRadius = 22,
  physics = 'institutional',
  brand,
  accentColor,
  zIndex = 40,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const accent = accentColor ?? resolveEditorialPalette(brand, accentColor).accent;

  const badgeIn = spring({
    frame: frame - (startFrame - badgeLeadInFrames),
    fps,
    config: resolveEditorialSpring(physics),
  });
  if (frame < startFrame - badgeLeadInFrames) return null;

  const radius = computeIrisRadius(frame, fps, startFrame, durationInFrames, fromRadius, toRadius, physics);
  const done = frame >= startFrame + durationInFrames;
  const ringOpacity = interpolate(radius, [0, toRadius * 0.15, toRadius * 0.7], [1, 0.9, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const badgeOpacity = interpolate(radius, [0, badgeRadius * 3], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill data-editorial-transition="iris-portal" style={{ zIndex, pointerEvents: 'none' }}>
      {radius > 0.5 || done ? (
        <AbsoluteFill
          style={{
            clipPath: done ? undefined : `circle(${radius.toFixed(2)}px at ${focal.x}px ${focal.y}px)`,
          }}
        >
          {children}
        </AbsoluteFill>
      ) : null}
      {!done ? (
        <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
          {radius > 0.5 ? (
            <circle cx={focal.x} cy={focal.y} r={radius} fill="none" stroke={accent} strokeWidth={6} opacity={ringOpacity} />
          ) : null}
          <circle
            cx={focal.x}
            cy={focal.y}
            r={badgeRadius * Math.min(1.08, badgeIn)}
            fill={accent}
            opacity={badgeOpacity}
          />
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};

export interface OpticalDefocusMorphProps {
  startFrame: number;
  durationInFrames?: number;
  maxBlurPx?: number;
  /** Total scale travel split across the handoff (e.g. 0.04 → out 1→1.02, in 0.98→1). */
  scaleDelta?: number;
  outgoing: React.ReactNode;
  incoming: React.ReactNode;
  zIndex?: number;
}

export interface DefocusState {
  blurPx: number;
  scale: number;
  showIncoming: boolean;
}

export function computeDefocusState(
  frame: number,
  startFrame: number,
  durationInFrames = 14,
  maxBlurPx = 10,
  scaleDelta = 0.04
): DefocusState {
  const span = Math.max(2, durationInFrames);
  if (frame < startFrame) return { blurPx: 0, scale: 1, showIncoming: false };
  if (frame >= startFrame + span) return { blurPx: 0, scale: 1, showIncoming: true };
  const t = (frame - startFrame) / span;
  const blurPx = Number((Math.sin(t * Math.PI) * maxBlurPx).toFixed(3));
  const half = scaleDelta / 2;
  const showIncoming = t >= 0.5;
  const scale = showIncoming
    ? interpolate(t, [0.5, 1], [1 - half, 1], { extrapolateRight: 'clamp' })
    : interpolate(t, [0, 0.5], [1, 1 + half], { extrapolateRight: 'clamp' });
  return { blurPx, scale: Number(scale.toFixed(5)), showIncoming };
}

export const OpticalDefocusMorph: React.FC<OpticalDefocusMorphProps> = ({
  startFrame,
  durationInFrames = 14,
  maxBlurPx = 10,
  scaleDelta = 0.04,
  outgoing,
  incoming,
  zIndex = 30,
}) => {
  const frame = useCurrentFrame();
  const { blurPx, scale, showIncoming } = computeDefocusState(
    frame,
    startFrame,
    durationInFrames,
    maxBlurPx,
    scaleDelta
  );

  return (
    <AbsoluteFill data-editorial-transition="optical-defocus" style={{ zIndex, overflow: 'hidden' }}>
      <AbsoluteFill
        style={{
          filter: blurPx > 0.01 ? `blur(${blurPx}px)` : undefined,
          transform: scale !== 1 ? `scale(${scale})` : undefined,
        }}
      >
        {showIncoming ? incoming : outgoing}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
