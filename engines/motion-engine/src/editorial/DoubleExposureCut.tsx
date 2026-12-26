import React from 'react';
import { AbsoluteFill, Img, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import type { ResolvedMotionBrand } from '../types.js';
import {
  hexToRgba,
  isEditorialVideoAsset,
  normalizeEditorialMediaPath,
  resolveEditorialPalette,
} from './editorial-tokens.js';

export interface DoubleExposureCutProps {
  startFrame: number;
  durationInFrames?: number;
  peakOpacity?: number;
  blendMode?: 'screen' | 'soft-light';
  mediaSrc?: string;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
  children?: React.ReactNode;
}

export function computeDoubleExposureOpacity(
  frame: number,
  startFrame: number,
  durationInFrames = 16,
  peakOpacity = 0.52
): number {
  if (durationInFrames <= 0 || frame <= startFrame || frame >= startFrame + durationInFrames) {
    return 0;
  }
  const t = (frame - startFrame) / durationInFrames;
  return Number((Math.sin(t * Math.PI) * peakOpacity).toFixed(4));
}

export const DoubleExposureCut: React.FC<DoubleExposureCutProps> = ({
  startFrame,
  durationInFrames = 16,
  peakOpacity = 0.52,
  blendMode = 'screen',
  mediaSrc,
  brand,
  accentColor,
  zIndex = 28,
  children,
}) => {
  const frame = useCurrentFrame();
  const palette = resolveEditorialPalette(brand, accentColor);
  const resolvedAccent = accentColor ?? palette.accent;
  const opacity = computeDoubleExposureOpacity(
    frame,
    startFrame,
    durationInFrames,
    peakOpacity
  );

  if (opacity <= 0.001) {
    return null;
  }

  const progress = (frame - startFrame) / Math.max(1, durationInFrames);
  const driftX = (progress - 0.5) * 48;
  const scale = 1.04 + Math.sin(progress * Math.PI) * 0.06;
  const normalized = mediaSrc ? normalizeEditorialMediaPath(mediaSrc) : undefined;

  return (
    <AbsoluteFill
      data-editorial-cut="double-exposure"
      style={{
        opacity,
        mixBlendMode: blendMode,
        pointerEvents: 'none',
        zIndex,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          transform: `translate3d(${driftX.toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`,
        }}
      >
        {normalized ? (
          isEditorialVideoAsset(normalized) ? (
            <OffthreadVideo
              src={staticFile(normalized)}
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Img
              src={staticFile(normalized)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )
        ) : (
          children ?? (
            <div
              style={{
                width: '100%',
                height: '100%',
                background: `radial-gradient(circle at 35% 30%, ${hexToRgba(resolvedAccent, 0.72)} 0%, transparent 54%), radial-gradient(circle at 72% 68%, rgba(255, 240, 212, 0.55) 0%, transparent 56%), linear-gradient(132deg, ${hexToRgba(palette.primary, 0.5)} 0%, transparent 65%)`,
              }}
            >
              <svg viewBox="0 0 1080 1920" width="100%" height="100%">
                <g opacity="0.52">
                  <polygon
                    points="0,240 1080,680 1080,960 0,520"
                    fill={resolvedAccent}
                    fillOpacity="0.28"
                  />
                  <polygon
                    points="0,780 1080,320 1080,520 0,980"
                    fill="#FFF7E6"
                    fillOpacity="0.34"
                  />
                  <circle
                    cx="540"
                    cy="860"
                    r="380"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity="0.35"
                    strokeWidth="2"
                  />
                </g>
              </svg>
            </div>
          )
        )}
      </div>
    </AbsoluteFill>
  );
};
