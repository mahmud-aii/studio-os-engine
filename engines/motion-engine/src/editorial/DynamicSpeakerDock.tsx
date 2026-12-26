import React from 'react';
import {
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { ResolvedMotionBrand } from '../types.js';
import {
  hexToRgba,
  normalizeEditorialMediaPath,
  resolveEditorialPalette,
} from './editorial-tokens.js';

export type SpeakerDockState =
  | 'FULL_BLEED'
  | 'TOP_DOCK'
  | 'BOTTOM_DOCK'
  | 'CENTER_BRIDGE'
  | 'PIP_TOP_RIGHT'
  | 'PIP_TOP_LEFT'
  | 'PIP_BOTTOM_CIRCLE';

export type SpeakerFilterMode = 'normal' | 'monochrome' | 'rackFocus';

export interface SpeakerDockRect {
  top: number;
  left: number;
  width: number;
  height: number;
  borderRadius: number;
}

export interface SpeakerDockKeyframe {
  atFrame: number;
  dock: SpeakerDockState;
  filter?: SpeakerFilterMode;
  floatingRim?: boolean;
  mirrorLeft?: boolean;
  filterRampFrames?: number;
}

export interface DynamicSpeakerDockProps {
  videoSrc?: string;
  dock?: SpeakerDockState;
  filter?: SpeakerFilterMode;
  floatingRim?: boolean;
  mirrorLeft?: boolean;
  objectPosition?: string;
  timeline?: SpeakerDockKeyframe[];
  muted?: boolean;
  volume?: number;
  startFrom?: number;
  zIndex?: number;
  brand?: ResolvedMotionBrand;
  accentColor?: string;
  fallbackContent?: React.ReactNode;
}

export const SPEAKER_SPRING_CONFIG = {
  stiffness: 210,
  damping: 24,
  mass: 0.85,
} as const;

export const SPEAKER_DOCK_RECTS: Record<SpeakerDockState, SpeakerDockRect> = {
  FULL_BLEED: { top: 0, left: 0, width: 1080, height: 1920, borderRadius: 0 },
  TOP_DOCK: { top: 56, left: 60, width: 960, height: 690, borderRadius: 28 },
  BOTTOM_DOCK: { top: 910, left: 60, width: 960, height: 710, borderRadius: 28 },
  CENTER_BRIDGE: { top: 510, left: 60, width: 960, height: 680, borderRadius: 28 },
  PIP_TOP_RIGHT: { top: 68, left: 716, width: 304, height: 304, borderRadius: 26 },
  PIP_TOP_LEFT: { top: 68, left: 60, width: 304, height: 304, borderRadius: 26 },
  PIP_BOTTOM_CIRCLE: { top: 1296, left: 724, width: 288, height: 288, borderRadius: 144 },
};

export function getSpeakerDockRect(
  dock: SpeakerDockState,
  mirrorLeft = false
): SpeakerDockRect {
  const base = SPEAKER_DOCK_RECTS[dock];
  if (dock === 'PIP_BOTTOM_CIRCLE' && mirrorLeft) {
    return { ...base, left: 68 };
  }
  return base;
}

interface FilterVector {
  saturate: number;
  contrast: number;
  brightness: number;
  blur: number;
}

function getFilterVector(mode: SpeakerFilterMode): FilterVector {
  switch (mode) {
    case 'monochrome':
      return { saturate: 0, contrast: 1.14, brightness: 0.9, blur: 0 };
    case 'rackFocus':
      return { saturate: 1, contrast: 1, brightness: 0.74, blur: 9 };
    case 'normal':
    default:
      return { saturate: 1, contrast: 1, brightness: 1, blur: 0 };
  }
}

const SyntheticPresenterStudioPlaceholder: React.FC<{
  frame: number;
  objectPosition: string;
  accent: string;
  primary: string;
}> = ({ frame, objectPosition, accent, primary }) => {
  const breathe = Math.sin(frame / 32) * 2.5;
  const microTurn = Math.sin(frame / 48) * 1.2;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        background: `linear-gradient(160deg, #1E282B 0%, #131B1E 48%, #0B1012 100%)`,
      }}
    >
      {/* Warm architectural key light & subtle brand fill */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(circle at 26% 18%, rgba(255, 240, 214, 0.24) 0%, rgba(255, 240, 214, 0) 56%), radial-gradient(circle at 82% 76%, ${hexToRgba(primary, 0.42)} 0%, transparent 62%)`,
        }}
      />
      {/* Soft angled studio window cast */}
      <div
        style={{
          position: 'absolute',
          inset: '-20%',
          transform: 'rotate(-28deg)',
          background:
            'repeating-linear-gradient(90deg, rgba(255,246,232,0.05) 0px, rgba(255,246,232,0.05) 48px, rgba(0,0,0,0.08) 48px, rgba(0,0,0,0.08) 104px)',
          filter: 'blur(14px)',
        }}
      />
      {/* Framed studio presenter silhouette calibrated near objectPosition 50% 20% */}
      <svg
        viewBox="0 0 1080 1920"
        preserveAspectRatio="xMidYMin slice"
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          objectPosition,
        }}
      >
        <defs>
          <linearGradient id="presenterSuitGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#263236" />
            <stop offset="55%" stopColor="#1A2327" />
            <stop offset="100%" stopColor="#10171A" />
          </linearGradient>
          <linearGradient id="presenterShirtGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F5F3EE" />
            <stop offset="100%" stopColor="#DDD8CE" />
          </linearGradient>
          <linearGradient id="presenterSkinGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#D7A98C" />
            <stop offset="65%" stopColor="#BD8B6F" />
            <stop offset="100%" stopColor="#9A6A52" />
          </linearGradient>
          <radialGradient id="studioRimGlow" cx="50%" cy="22%" r="44%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.24" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="540" cy="430" r="460" fill="url(#studioRimGlow)" />

        <g transform={`translate(${microTurn}, ${breathe})`}>
          {/* Tailored shoulders & torso (y: 660..1920) */}
          <path
            d="M110 1920 L158 1030 C172 865 288 785 432 748 L648 748 C792 785 908 865 922 1030 L970 1920 Z"
            fill="url(#presenterSuitGrad)"
          />
          {/* Crisp studio lapel & shirt V */}
          <path d="M446 746 L540 1070 L634 746 Z" fill="url(#presenterShirtGrad)" />
          <path d="M402 752 L488 1065 L430 1085 L350 810 Z" fill="#1F2A2E" />
          <path d="M678 752 L592 1065 L650 1085 L730 810 Z" fill="#1F2A2E" />
          {/* Subtle pocket square accent */}
          <path d="M686 968 L742 946 L750 982 L688 994 Z" fill={accent} fillOpacity="0.72" />

          {/* Neck */}
          <path
            d="M476 620 L476 776 C508 808 572 808 604 776 L604 620 Z"
            fill="#AE7D63"
          />

          {/* Head centered at (540, 420) — matches 50% 20% optical framing */}
          <ellipse cx="412" cy="456" rx="22" ry="42" fill="#B68468" />
          <ellipse cx="668" cy="456" rx="22" ry="42" fill="#A9775C" />
          <path
            d="M416 392 C416 254 472 204 540 204 C608 204 664 254 664 392 C664 514 614 644 540 644 C466 644 416 514 416 392 Z"
            fill="url(#presenterSkinGrad)"
          />

          {/* Hair & architectural beard silhouette */}
          <path
            d="M412 372 C406 238 468 184 544 184 C624 184 674 236 668 372 C650 318 608 290 540 290 C474 290 432 318 412 372 Z"
            fill="#1D2024"
          />
          <path
            d="M424 494 C434 596 482 650 540 650 C598 650 646 596 656 494 C644 548 604 594 540 594 C476 594 436 548 424 494 Z"
            fill="#24272B"
            fillOpacity="0.88"
          />

          {/* Subtle facial structure */}
          <path
            d="M460 398 Q490 388 516 398"
            fill="none"
            stroke="#22252A"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M564 398 Q590 388 620 398"
            fill="none"
            stroke="#22252A"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <ellipse cx="488" cy="432" rx="14" ry="8" fill="#1F2328" />
          <ellipse cx="592" cy="432" rx="14" ry="8" fill="#1F2328" />
          <circle cx="484" cy="430" r="3" fill="#FFFDF8" />
          <circle cx="588" cy="430" r="3" fill="#FFFDF8" />
          <path
            d="M506 544 Q540 562 574 544"
            fill="none"
            stroke="#8D5D49"
            strokeWidth="6"
            strokeLinecap="round"
          />

          {/* Key-light contour rim on speaker silhouette */}
          <path
            d="M428 282 C464 218 524 198 584 210"
            fill="none"
            stroke="rgba(255,244,224,0.34)"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
      </svg>
    </div>
  );
};

export const DynamicSpeakerDock: React.FC<DynamicSpeakerDockProps> = ({
  videoSrc,
  dock = 'FULL_BLEED',
  filter = 'normal',
  floatingRim = false,
  mirrorLeft = false,
  objectPosition = '50% 20%',
  timeline,
  muted = true,
  volume = 0,
  startFrom = 0,
  zIndex = 5,
  brand,
  accentColor,
  fallbackContent,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const palette = resolveEditorialPalette(brand, accentColor);

  const sortedKeyframes: SpeakerDockKeyframe[] =
    timeline && timeline.length > 0
      ? [...timeline].sort((a, b) => a.atFrame - b.atFrame)
      : [{ atFrame: 0, dock, filter, floatingRim, mirrorLeft }];

  const first = sortedKeyframes[0];
  let currentRect = getSpeakerDockRect(first.dock, Boolean(first.mirrorLeft));
  let currentFilter = getFilterVector(first.filter ?? 'normal');
  let activeDock = first.dock;
  let activeFloatingRim = Boolean(first.floatingRim);

  for (let i = 1; i < sortedKeyframes.length; i++) {
    const kf = sortedKeyframes[i];
    if (frame < kf.atFrame) break;

    const localFrame = frame - kf.atFrame;
    const dockSpring = spring({
      fps,
      frame: localFrame,
      config: SPEAKER_SPRING_CONFIG,
    });
    const targetRect = getSpeakerDockRect(kf.dock, Boolean(kf.mirrorLeft));
    currentRect = {
      top: interpolate(dockSpring, [0, 1], [currentRect.top, targetRect.top]),
      left: interpolate(dockSpring, [0, 1], [currentRect.left, targetRect.left]),
      width: interpolate(dockSpring, [0, 1], [currentRect.width, targetRect.width]),
      height: interpolate(dockSpring, [0, 1], [currentRect.height, targetRect.height]),
      borderRadius: interpolate(
        dockSpring,
        [0, 1],
        [currentRect.borderRadius, targetRect.borderRadius]
      ),
    };

    const nextFilterMode = kf.filter ?? sortedKeyframes[i - 1].filter ?? 'normal';
    const prevFilterMode = sortedKeyframes[i - 1].filter ?? 'normal';
    const targetFilter = getFilterVector(nextFilterMode);
    const rampDuration =
      kf.filterRampFrames ??
      (nextFilterMode === 'monochrome' || prevFilterMode === 'monochrome' ? 8 : 12);
    const filterT =
      nextFilterMode === prevFilterMode
        ? 1
        : interpolate(localFrame, [0, Math.max(1, rampDuration)], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });

    currentFilter = {
      saturate: interpolate(filterT, [0, 1], [currentFilter.saturate, targetFilter.saturate]),
      contrast: interpolate(filterT, [0, 1], [currentFilter.contrast, targetFilter.contrast]),
      brightness: interpolate(
        filterT,
        [0, 1],
        [currentFilter.brightness, targetFilter.brightness]
      ),
      blur: interpolate(filterT, [0, 1], [currentFilter.blur, targetFilter.blur]),
    };

    activeDock = kf.dock;
    activeFloatingRim = Boolean(kf.floatingRim);
  }

  const isBottomCircle = activeDock === 'PIP_BOTTOM_CIRCLE';
  const isTopFloatingRim = activeDock === 'TOP_DOCK' && activeFloatingRim;
  const isPipCard =
    activeDock === 'PIP_TOP_RIGHT' || activeDock === 'PIP_TOP_LEFT';

  const borderStyle = isBottomCircle
    ? '3.5px solid rgba(255, 255, 255, 0.9)'
    : isTopFloatingRim
      ? '2px solid rgba(255, 255, 255, 0.85)'
      : isPipCard
        ? '2px solid rgba(255, 255, 255, 0.55)'
        : activeDock === 'FULL_BLEED'
          ? 'none'
          : '1.5px solid rgba(255, 255, 255, 0.36)';

  const boxShadowStyle = isBottomCircle
    ? '0 22px 48px rgba(6, 10, 16, 0.42), 0 6px 18px rgba(6, 10, 16, 0.24)'
    : isTopFloatingRim
      ? '0 32px 72px rgba(8, 12, 18, 0.46), 0 12px 28px rgba(8, 12, 18, 0.24)'
      : activeDock === 'FULL_BLEED'
        ? 'none'
        : '0 22px 54px rgba(8, 12, 18, 0.34)';

  const cssFilter = `saturate(${currentFilter.saturate.toFixed(3)}) contrast(${currentFilter.contrast.toFixed(3)}) brightness(${currentFilter.brightness.toFixed(3)}) blur(${currentFilter.blur.toFixed(2)}px)`;
  const normalizedVideo = videoSrc ? normalizeEditorialMediaPath(videoSrc) : undefined;

  return (
    <div
      data-speaker-dock={activeDock}
      style={{
        position: 'absolute',
        top: currentRect.top,
        left: currentRect.left,
        width: currentRect.width,
        height: currentRect.height,
        borderRadius: currentRect.borderRadius,
        overflow: 'hidden',
        border: borderStyle,
        boxSizing: 'border-box',
        boxShadow: boxShadowStyle,
        zIndex,
        backgroundColor: '#0E1518',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          filter: cssFilter,
          transform: currentFilter.blur > 0.2 ? 'scale(1.04)' : 'scale(1)',
        }}
      >
        {normalizedVideo ? (
          <OffthreadVideo
            src={staticFile(normalizedVideo)}
            muted={muted}
            volume={volume}
            startFrom={startFrom}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition,
            }}
          />
        ) : (
          fallbackContent ?? (
            <SyntheticPresenterStudioPlaceholder
              frame={frame}
              objectPosition={objectPosition}
              accent={palette.accent}
              primary={palette.primary}
            />
          )
        )}
      </div>
    </div>
  );
};
