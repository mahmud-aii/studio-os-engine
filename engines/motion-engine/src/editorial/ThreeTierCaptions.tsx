import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BidiText } from '../text-helpers.js';
import type { ResolvedMotionBrand } from '../types.js';
import {
  hexToRgba,
  resolveEditorialFonts,
  resolveEditorialPalette,
} from './editorial-tokens.js';
import { KashidaEditorialTitle } from './KashidaEditorialTitle.js';

export type EditorialCaptionTier = 'whisper' | 'thesis' | 'ghost';

export interface EditorialCaptionCue {
  id?: string;
  tier: EditorialCaptionTier;
  startFrame: number;
  endFrame: number;
  text: string;
  activeWord?: string;
  eyebrow?: string;
  kashidaCount?: number;
  kashidaWord?: string;
}

export interface ThreeTierCaptionsProps {
  cues?: EditorialCaptionCue[];
  tier?: EditorialCaptionTier;
  text?: string;
  activeWord?: string;
  eyebrow?: string;
  kashidaCount?: number;
  kashidaWord?: string;
  startFrame?: number;
  applyBackdropRackFocus?: boolean;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  zIndex?: number;
}

export function getActiveEditorialCue(
  cues: EditorialCaptionCue[] | undefined,
  frame: number
): EditorialCaptionCue | null {
  if (!cues || cues.length === 0) return null;
  return cues.find((c) => frame >= c.startFrame && frame <= c.endFrame) ?? null;
}

export function isThesisRackFocusActive(
  cues: EditorialCaptionCue[] | undefined,
  frame: number
): boolean {
  const active = getActiveEditorialCue(cues, frame);
  return active?.tier === 'thesis';
}

function renderWhisperHighlight(
  text: string,
  activeWord: string | undefined,
  accent: string,
  direction: 'rtl' | 'ltr'
): React.ReactNode {
  if (!activeWord || !activeWord.trim()) {
    return <BidiText text={text} direction={direction} />;
  }
  const idx = text.indexOf(activeWord);
  if (idx === -1) {
    return <BidiText text={text} direction={direction} />;
  }
  const before = text.slice(0, idx);
  const hit = text.slice(idx, idx + activeWord.length);
  const after = text.slice(idx + activeWord.length);

  return (
    <>
      {before ? <BidiText text={before} direction={direction} /> : null}
      <span
        style={{
          color: accent,
          fontWeight: 900,
          textShadow: `0 0 18px ${hexToRgba(accent, 0.45)}`,
        }}
      >
        <BidiText text={hit} direction={direction} />
      </span>
      {after ? <BidiText text={after} direction={direction} /> : null}
    </>
  );
}

export const ThreeTierCaptions: React.FC<ThreeTierCaptionsProps> = ({
  cues,
  tier,
  text,
  activeWord,
  eyebrow,
  kashidaCount = 2,
  kashidaWord,
  startFrame = 0,
  applyBackdropRackFocus = false,
  brand,
  accentColor,
  zIndex = 26,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);
  const fonts = resolveEditorialFonts(brand);
  const resolvedAccent = accentColor ?? palette.accent;

  const activeCue: EditorialCaptionCue | null =
    cues && cues.length > 0
      ? getActiveEditorialCue(cues, frame)
      : tier && text
        ? {
            tier,
            text,
            activeWord,
            eyebrow,
            kashidaCount,
            kashidaWord,
            startFrame,
            endFrame: Number.MAX_SAFE_INTEGER,
          }
        : null;

  if (!activeCue) {
    return null;
  }

  const localFrame = Math.max(0, frame - activeCue.startFrame);
  const enter = spring({
    fps,
    frame: localFrame,
    config: { stiffness: 215, damping: 23, mass: 0.85 },
  });

  if (activeCue.tier === 'whisper') {
    return (
      <div
        data-caption-tier="whisper"
        dir={palette.direction}
        style={{
          position: 'absolute',
          top: 1240,
          left: 72,
          right: 72,
          zIndex,
          display: 'flex',
          justifyContent: 'center',
          pointerEvents: 'none',
          opacity: enter,
          transform: `translateY(${interpolate(enter, [0, 1], [18, 0])}px)`,
        }}
      >
        <div
          style={{
            maxWidth: '100%',
            padding: '20px 38px',
            borderRadius: 999,
            backgroundColor: 'rgba(10, 15, 22, 0.78)',
            backdropFilter: 'blur(18px) saturate(135%)',
            WebkitBackdropFilter: 'blur(18px) saturate(135%)',
            borderTop: '1.5px solid rgba(255, 255, 255, 0.48)',
            borderLeft: '1px solid rgba(255, 255, 255, 0.18)',
            borderRight: '1px solid rgba(255, 255, 255, 0.18)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
            boxShadow: '0 18px 42px rgba(4, 8, 12, 0.42)',
            textAlign: 'center',
          }}
        >
          <span
            style={{
              fontFamily: fonts.heading,
              fontSize: 34,
              fontWeight: 700,
              lineHeight: 1.4,
              color: '#F8FAFC',
              letterSpacing: fonts.letterSpacing,
            }}
          >
            {renderWhisperHighlight(
              activeCue.text,
              activeCue.activeWord,
              resolvedAccent,
              palette.direction
            )}
          </span>
        </div>
      </div>
    );
  }

  if (activeCue.tier === 'thesis') {
    return (
      <AbsoluteFill
        data-caption-tier="thesis"
        style={{
          zIndex,
          pointerEvents: 'none',
        }}
      >
        {applyBackdropRackFocus ? (
          <AbsoluteFill
            style={{
              backdropFilter: 'blur(9px) brightness(0.74)',
              WebkitBackdropFilter: 'blur(9px) brightness(0.74)',
              backgroundColor: 'rgba(6, 10, 14, 0.22)',
            }}
          />
        ) : null}

        {/* Centered editorial takeaway inside y: 580..760 */}
        <div
          dir={palette.direction}
          style={{
            position: 'absolute',
            top: 580,
            left: 64,
            right: 64,
            minHeight: 180,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            padding: '22px 26px',
            borderRadius: 32,
            background:
              'radial-gradient(ellipse at center, rgba(8, 14, 18, 0.62) 0%, rgba(8, 14, 18, 0.18) 72%, rgba(8, 14, 18, 0) 100%)',
          }}
        >
          {activeCue.eyebrow ? (
            <span
              style={{
                padding: '7px 20px',
                borderRadius: 999,
                backgroundColor: hexToRgba(resolvedAccent, 0.2),
                border: `1.5px solid ${hexToRgba(resolvedAccent, 0.65)}`,
                fontFamily: fonts.mono,
                fontSize: 18,
                fontWeight: 700,
                color: resolvedAccent,
                letterSpacing: fonts.letterSpacing,
              }}
            >
              <BidiText text={activeCue.eyebrow} direction={palette.direction} />
            </span>
          ) : null}

          <KashidaEditorialTitle
            text={activeCue.text}
            kashidaCount={activeCue.kashidaCount ?? 2}
            kashidaWord={activeCue.kashidaWord}
            fontSize={72}
            lineHeight={1.28}
            align="center"
            fillColor="#FFFFFF"
            strokeColor={resolvedAccent}
            strokeOpacity={0.62}
            strokeOffset={{ x: 0, y: 0 }}
            startFrame={activeCue.startFrame}
            brand={brand}
            accentColor={resolvedAccent}
          />
        </div>
      </AbsoluteFill>
    );
  }

  // tier === 'ghost'
  return (
    <div
      data-caption-tier="ghost"
      dir={palette.direction}
      style={{
        position: 'absolute',
        top: 1200,
        left: 72,
        right: 72,
        height: 180,
        zIndex,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        pointerEvents: 'none',
        opacity: 0.78 * enter,
        transform: `translateY(${interpolate(enter, [0, 1], [16, 0])}px)`,
      }}
    >
      <div
        style={{
          fontFamily: fonts.cairoDisplay,
          fontSize: 52,
          fontWeight: 800,
          lineHeight: 1.32,
          color: '#FFFFFF',
          letterSpacing: fonts.letterSpacing,
          textShadow: '0 10px 30px rgba(0, 0, 0, 0.65)',
        }}
      >
        <BidiText text={activeCue.text} direction={palette.direction} />
      </div>
    </div>
  );
};
