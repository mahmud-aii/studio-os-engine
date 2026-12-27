import React from 'react';
import { Composition } from 'remotion';
import { GRID_WIDTH, QaGrid, calculateQaGridHeight } from './QaGrid.js';
import { StudioReel } from './StudioReel.js';
import {
  DEFAULT_FPS,
  DEFAULT_HEIGHT,
  DEFAULT_WIDTH,
  computeSceneTimeline,
  type QaGridProps,
  type ReelInputProps,
} from './types.js';

const FALLBACK_REEL_PROPS: ReelInputProps = {
  order: {
    orderId: 'template-preview',
    brand: '_template',
    locale: 'ar',
    fps: 60,
    width: 1080,
    height: 1920,
    scenes: [
      {
        id: 'hook-1',
        type: 'hook-kinetic',
        durationInSeconds: 3,
        headline: 'نظام إنتاج إبداعي معياري',
        highlightText: 'إبداعي معياري',
        subheadline: 'معاينة افتراضية للمشاهد',
      },
    ],
  },
  brand: {
    brandId: '_template',
    displayName: 'Studio Template',
    locale: 'ar',
    direction: 'rtl',
    officialName: 'استوديو القالب',
    tagline: 'نظام هوية بصري معياري',
    logoDataUri:
      'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCIgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0Ij48cmVjdCB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHJ4PSIxMiIgZmlsbD0iIzBGMTcyQSIvPjwvc3ZnPg==',
    logoOnDarkDataUri:
      'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCIgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0Ij48cmVjdCB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHJ4PSIxMiIgZmlsbD0iIzBGMTcyQSIvPjwvc3ZnPg==',
    logoOnLightDataUri:
      'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCIgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0Ij48cmVjdCB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHJ4PSIxMiIgZmlsbD0iIzBGMTcyQSIvPjwvc3ZnPg==',
    logoIsFullLockup: false,
    latinFont: 'Plus Jakarta Sans',
    palette: {
      primary: '#0F172A',
      secondary: '#1E293B',
      surface: '#161E2E',
      background: '#0B0F19',
      ink: '#F8FAFC',
      muted: '#94A3B8',
      accent: '#D4AF37',
      maxAccentRatio: 0.05,
    },
    fonts: {
      heading: 'Cairo',
      body: 'IBM Plex Sans Arabic',
      mono: 'JetBrains Mono',
    },
    arabicLetterSpacing: '0px',
  },
};

const FALLBACK_QA_PROPS: QaGridProps = {
  orderId: 'template-preview',
  brandId: '_template',
  locale: 'ar',
  direction: 'rtl',
  fps: 60,
  width: 1080,
  height: 1920,
  tiles: [],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="StudioReel"
        component={StudioReel}
        durationInFrames={180}
        fps={DEFAULT_FPS}
        width={DEFAULT_WIDTH}
        height={DEFAULT_HEIGHT}
        defaultProps={FALLBACK_REEL_PROPS}
        calculateMetadata={({ props }) => {
          const fps = props.order.fps ?? DEFAULT_FPS;
          const { totalFrames } = computeSceneTimeline(props.order.scenes, fps);
          return {
            fps,
            width: props.order.width ?? DEFAULT_WIDTH,
            height: props.order.height ?? DEFAULT_HEIGHT,
            durationInFrames: totalFrames,
          };
        }}
      />
      <Composition
        id="MotionQaGrid"
        component={QaGrid}
        durationInFrames={1}
        fps={DEFAULT_FPS}
        width={GRID_WIDTH}
        height={1200}
        defaultProps={FALLBACK_QA_PROPS}
        calculateMetadata={({ props }) => ({
          fps: DEFAULT_FPS,
          width: GRID_WIDTH,
          height: calculateQaGridHeight(props.tiles.length),
          durationInFrames: 1,
        })}
      />
    </>
  );
};
