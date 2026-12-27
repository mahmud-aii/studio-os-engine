import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  continueRender,
  delayRender,
  staticFile,
} from 'remotion';
import { ensureSharedFontsReady } from '@studio-os/shared-fonts';
import { CaptionsOverlay } from './CaptionsOverlay.js';
import {
  DEFAULT_DUCKING_DB,
  computeDuckedBgmVolume,
  type FrameRange,
} from './audio-ducking.js';
import { RenderScene } from './scenes/index.js';
import { SceneChrome, resolveMotionTheme } from './text-helpers.js';
import {
  DEFAULT_FPS,
  computeSceneTimeline,
  type ReelInputProps,
} from './types.js';

export const StudioReel: React.FC<ReelInputProps> = ({ order, brand }) => {
  const [fontHandle] = useState(() => delayRender('Loading local shared-fonts'));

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

  const fps = order.fps ?? DEFAULT_FPS;
  const theme = resolveMotionTheme(brand, order.themeVariant ?? 'dark');
  const { items, totalFrames } = computeSceneTimeline(order.scenes, fps);

  const globalVoSrc = order.audio?.voiceover?.src?.trim() || undefined;
  const bgmSrc = order.audio?.bgm?.src?.trim() || undefined;
  const bgmBaseVolume = order.audio?.bgm?.baseVolume ?? 0.65;
  const bgmDuckingDb = order.audio?.bgm?.duckingDb ?? DEFAULT_DUCKING_DB;
  const bgmFadeInFrames = Math.round((order.audio?.bgm?.fadeInSec ?? 0.6) * fps);
  const bgmFadeOutFrames = Math.round((order.audio?.bgm?.fadeOutSec ?? 1.0) * fps);

  const voRanges: FrameRange[] = [];
  if (globalVoSrc) {
    voRanges.push({ startFrame: 0, endFrame: totalFrames });
  } else {
    for (const item of items) {
      if (item.scene.voiceover?.src?.trim()) {
        voRanges.push({
          startFrame: item.startFrame,
          endFrame: item.startFrame + item.durationInFrames,
        });
      }
    }
  }

  const hasSignatureStage = items.some(
    (item) =>
      item.scene.type === 'signature-hybrid-reel' || item.scene.type === 'signature-cover'
  );
  const hasCaptions = Boolean(!hasSignatureStage && order.captions && order.captions.length > 0);

  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg }}>
      {bgmSrc ? (
        <Audio
          src={staticFile(bgmSrc)}
          loop
          volume={(f) =>
            computeDuckedBgmVolume(f, voRanges, bgmBaseVolume, bgmDuckingDb, {
              totalFrames,
              fadeInFrames: bgmFadeInFrames,
              fadeOutFrames: bgmFadeOutFrames,
            })
          }
        />
      ) : null}

      {globalVoSrc ? <Audio src={staticFile(globalVoSrc)} volume={1} /> : null}

      {items.map((item) => {
        const sceneVoSrc = item.scene.voiceover?.src?.trim() || undefined;
        const useStudioChrome =
          item.scene.type !== 'signature-hybrid-reel' &&
          item.scene.type !== 'signature-cover' &&
          (item.scene.type !== 'custom' || item.scene.chrome === 'studio');
        return (
          <Sequence
            key={item.scene.id}
            from={item.startFrame}
            durationInFrames={item.durationInFrames}
            name={item.scene.id}
          >
            {sceneVoSrc ? <Audio src={staticFile(sceneVoSrc)} volume={1} /> : null}
            {useStudioChrome ? (
              <SceneChrome
                brand={brand}
                theme={theme}
                sceneIndex={item.index}
                totalScenes={items.length}
                transition={item.scene.transition ?? order.transition}
                hasCaptions={hasCaptions}
              >
                <RenderScene scene={item.scene} brand={brand} theme={theme} />
              </SceneChrome>
            ) : (
              <AbsoluteFill
                dir={brand.direction}
                style={{
                  backgroundColor: theme.bg,
                  color: theme.ink,
                  overflow: 'hidden',
                }}
              >
                <RenderScene scene={item.scene} brand={brand} theme={theme} />
              </AbsoluteFill>
            )}
          </Sequence>
        );
      })}

      {!hasSignatureStage ? (
        <CaptionsOverlay captions={order.captions} brand={brand} theme={theme} />
      ) : null}
    </AbsoluteFill>
  );
};
