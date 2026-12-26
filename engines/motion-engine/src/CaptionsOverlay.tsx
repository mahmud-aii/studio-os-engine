import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { buildFontStack, scriptForLocale } from '@studio-os/shared-fonts';
import { BidiText, type MotionTheme } from './text-helpers.js';
import type { CaptionCue, Direction, ResolvedMotionBrand } from './types.js';

function renderHighlightedCaption(
  text: string,
  highlight: string | undefined,
  accentColor: string,
  direction: Direction
): React.ReactNode {
  if (!highlight || !highlight.trim()) {
    return <BidiText text={text} direction={direction} />;
  }

  const idx = text.indexOf(highlight);
  if (idx === -1) {
    return <BidiText text={text} direction={direction} />;
  }

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + highlight.length);
  const after = text.slice(idx + highlight.length);

  return (
    <>
      {before ? <BidiText text={before} direction={direction} /> : null}
      <span style={{ color: accentColor, fontWeight: 800 }}>
        <BidiText text={match} direction={direction} />
      </span>
      {after ? <BidiText text={after} direction={direction} /> : null}
    </>
  );
}

export const CaptionsOverlay: React.FC<{
  captions?: CaptionCue[];
  brand: ResolvedMotionBrand;
  theme: MotionTheme;
}> = ({ captions, brand, theme }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!captions || captions.length === 0) {
    return null;
  }

  const currentTimeMs = (frame / fps) * 1000;
  const activeCue = captions.find(
    (cue) => currentTimeMs >= cue.startMs && currentTimeMs <= cue.endMs
  );

  if (!activeCue) {
    return null;
  }

  const cueStartFrame = Math.round((activeCue.startMs / 1000) * fps);
  const localFrame = Math.max(0, frame - cueStartFrame);
  const enter = spring({
    fps,
    frame: localFrame,
    config: { damping: 22, stiffness: 220 },
  });

  const script = scriptForLocale(brand.locale);
  const headingFont = buildFontStack(brand.fonts.heading, script, 'heading');
  const letterSpacing = script === 'arabic' ? brand.arabicLetterSpacing : '-0.01em';

  return (
    <div
      dir={brand.direction}
      style={{
        position: 'absolute',
        bottom: 218,
        left: 84,
        right: 84,
        zIndex: 15,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          maxWidth: '100%',
          padding: '16px 30px',
          borderRadius: 20,
          backgroundColor: 'rgba(11, 15, 25, 0.9)',
          border: `1.5px solid ${theme.border}`,
          borderInlineStart: `5px solid ${theme.accent}`,
          boxShadow: '0 14px 36px rgba(0, 0, 0, 0.38)',
          opacity: interpolate(enter, [0, 1], [0, 1]),
          transform: `translateY(${interpolate(enter, [0, 1], [14, 0])}px) scale(${interpolate(
            enter,
            [0, 1],
            [0.97, 1]
          )})`,
          textAlign: 'center',
        }}
      >
        <span
          style={{
            fontFamily: headingFont,
            fontSize: 32,
            fontWeight: 700,
            lineHeight: 1.4,
            color: '#F9FAFB',
            letterSpacing,
          }}
        >
          {renderHighlightedCaption(
            activeCue.text,
            activeCue.highlight,
            theme.accent,
            brand.direction
          )}
        </span>
      </div>
    </div>
  );
};
