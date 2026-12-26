import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import {
  openBrowser,
  renderMedia,
  renderStill,
  selectComposition,
} from '@remotion/renderer';
import {
  DEFAULT_FPS,
  computeSceneTimeline,
  resolveMotionBrand,
  type BrandTokens,
  type MotionOrder,
  type QaGridProps,
  type QaStillTile,
  type ReelInputProps,
} from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

function resolveBrowserExecutable(): string | undefined {
  const explicit = process.env.REMOTION_BROWSER_EXECUTABLE?.trim();
  return explicit ? explicit : undefined;
}

function parseMode(): 'qa-stills' | 'render' {
  const modeArg = process.argv.find((arg) => arg.startsWith('--mode='));
  if (modeArg === '--mode=render') return 'render';
  return 'qa-stills';
}

function parseFrameRange(): [number, number] | undefined {
  const framesArg = process.argv.find((arg) => arg.startsWith('--frames='));
  if (!framesArg) return undefined;
  const match = /^--frames=(\d+)-(\d+)$/.exec(framesArg);
  if (!match) {
    throw new Error(`Invalid --frames flag "${framesArg}". Expected --frames=START-END`);
  }
  const start = Number(match[1]);
  const end = Number(match[2]);
  if (end < start) {
    throw new Error(`Invalid --frames range ${start}-${end}: end must be >= start`);
  }
  return [start, end];
}

async function resolveLogoDataUri(
  brandDir: string,
  tokens: BrandTokens,
  locale: MotionOrder['locale'],
  division: string | undefined,
  themeVariant: MotionOrder['themeVariant']
): Promise<string> {
  const divGlossary = division
    ? tokens.divisions?.[division]?.glossary?.[locale]
    : undefined;
  const baseGlossary = tokens.glossary[locale];
  const logoRel =
    themeVariant === 'light'
      ? divGlossary?.logoOnLight ??
        divGlossary?.logo ??
        baseGlossary?.logoOnLight ??
        baseGlossary?.logo
      : divGlossary?.logoOnDark ??
        divGlossary?.logo ??
        baseGlossary?.logoOnDark ??
        baseGlossary?.logo;
  if (!logoRel) {
    throw new Error(`Missing logo for brand=${tokens.brandId} locale=${locale}`);
  }
  const svgBuffer = await readFile(path.join(brandDir, logoRel));
  return `data:image/svg+xml;base64,${svgBuffer.toString('base64')}`;
}

function findCustomComponentName(order: MotionOrder): string | undefined {
  for (const s of order.scenes ?? []) {
    if (s.type === 'custom') return s.component;
  }
  if (order.cover?.component) return order.cover.component;
  for (const r of order.reels ?? []) {
    if (r.cover?.component) return r.cover.component;
    for (const s of r.scenes ?? []) {
      if (s.type === 'custom') return s.component;
    }
  }
  return undefined;
}

async function main() {
  const mode = parseMode();
  const activeDir = path.join(REPO_ROOT, 'orders', 'active', 'motion');
  const orderPath = path.join(activeDir, 'order.json');
  const order = JSON.parse(await readFile(orderPath, 'utf8')) as MotionOrder;

  const brandDir = path.join(REPO_ROOT, 'brands', order.brand);
  const tokens = JSON.parse(
    await readFile(path.join(brandDir, 'tokens.json'), 'utf8')
  ) as BrandTokens;

  const customComponent = findCustomComponentName(order);
  const customSceneAbsPath = customComponent
    ? path.join(activeDir, customComponent)
    : path.join(__dirname, 'scenes', 'FallbackCustomScene.tsx');

  const mediaDir = path.join(REPO_ROOT, '.cache', 'media');
  await mkdir(path.join(mediaDir, 'audio'), { recursive: true });
  await mkdir(path.join(mediaDir, 'images'), { recursive: true });
  await mkdir(path.join(mediaDir, 'videos'), { recursive: true });

  const masterAudioScript = path.join(activeDir, 'master-audio.mjs');
  let hasMasterScript = false;
  try {
    await access(masterAudioScript);
    hasMasterScript = true;
  } catch {
    hasMasterScript = false;
  }
  if (hasMasterScript) {
    execFileSync(process.execPath, [masterAudioScript], {
      cwd: REPO_ROOT,
      stdio: 'inherit',
    });
  }

  const entryPoint = path.join(__dirname, 'index.ts');
  const serveUrl = await bundle({
    entryPoint,
    publicDir: mediaDir,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        modules: [
          path.resolve(__dirname, '..', 'node_modules'),
          ...(config.resolve?.modules ?? ['node_modules']),
        ],
        extensionAlias: {
          '.js': ['.ts', '.tsx', '.js'],
          '.mjs': ['.mts', '.mjs'],
        },
        alias: {
          ...(config.resolve?.alias ?? {}),
          '@active-custom-scene': customSceneAbsPath,
          '@studio-os/motion-engine/editorial': path.join(__dirname, 'editorial', 'index.ts'),
          '@motion-editorial': path.join(__dirname, 'editorial', 'index.ts'),
        },
      },
    }),
  });

  const browserExecutable = resolveBrowserExecutable();
  const glEnv = process.env.REMOTION_GL?.trim() as
    | 'angle'
    | 'swangle'
    | 'egl'
    | 'swiftshader'
    | 'vulkan'
    | 'angle-egl'
    | undefined;
  const browser = await openBrowser('chrome', {
    browserExecutable,
    chromiumOptions: {
      disableWebSecurity: true,
      ...(glEnv ? { gl: glEnv } : {}),
    },
  });

  const previewsDir = path.join(REPO_ROOT, '.cache', 'previews');
  const tempStillsDir = path.join(previewsDir, '_motion_stills_tmp');
  await mkdir(tempStillsDir, { recursive: true });
  const qaGridPath = path.join(previewsDir, 'motion-qa-stills.png');

  const isBatch = Array.isArray(order.reels) && order.reels.length > 0;
  const reelUnits = isBatch
    ? (order.reels ?? []).map((reel) => {
        const resolvedVariant =
          reel.themeVariant ?? (reel.theme === 'light' ? 'light' : order.themeVariant ?? 'dark');
        const subOrder: MotionOrder = {
          orderId: reel.id,
          brand: order.brand,
          division: order.division,
          locale: order.locale,
          fps: order.fps,
          width: order.width,
          height: order.height,
          themeVariant: resolvedVariant,
          transition: reel.transition ?? order.transition,
          captions: reel.captions,
          audio: reel.audio,
          scenes: reel.scenes,
        };
        return {
          reelId: reel.id,
          reelCode: reel.code,
          cover: reel.cover,
          subOrder,
        };
      })
    : [
        {
          reelId: order.orderId,
          reelCode: undefined as string | undefined,
          cover: order.cover,
          subOrder: {
            ...order,
            scenes: order.scenes ?? [],
          },
        },
      ];

  try {
    const fps = order.fps ?? DEFAULT_FPS;
    const tiles: QaStillTile[] = [];
    const outDir = path.join(REPO_ROOT, 'out', 'motion', order.orderId);
    if (mode === 'render') {
      await mkdir(outDir, { recursive: true });
    }

    let primaryBrand = resolveMotionBrand(
      tokens,
      order.locale,
      await resolveLogoDataUri(
        brandDir,
        tokens,
        order.locale,
        order.division,
        order.themeVariant
      ),
      order.division
    );
    let compWidth: number = order.width ?? 1080;
    let compHeight: number = order.height ?? 1920;

    for (const unit of reelUnits) {
      const logoUri = await resolveLogoDataUri(
        brandDir,
        tokens,
        unit.subOrder.locale,
        unit.subOrder.division,
        unit.subOrder.themeVariant
      );
      const brand = resolveMotionBrand(
        tokens,
        unit.subOrder.locale,
        logoUri,
        unit.subOrder.division
      );
      primaryBrand = brand;
      const prefix = unit.reelCode ? `[${unit.reelCode}] ` : '';

      // 1. Optional bespoke 9:16 editorial cover poster still
      if (unit.cover) {
        const coverOrder: MotionOrder = {
          orderId: `${unit.reelId}-cover`,
          brand: unit.subOrder.brand,
          division: unit.subOrder.division,
          locale: unit.subOrder.locale,
          fps: unit.subOrder.fps,
          width: unit.subOrder.width,
          height: unit.subOrder.height,
          themeVariant: unit.subOrder.themeVariant,
          scenes: [
            {
              id: `${unit.reelId}-cover-scene`,
              type: 'custom',
              component: unit.cover.component,
              chrome: 'none',
              durationInSeconds: 1,
              props: unit.cover.props,
            },
          ],
        };
        const coverInputProps: ReelInputProps = { order: coverOrder, brand };
        const coverComposition = await selectComposition({
          serveUrl,
          id: 'StudioReel',
          inputProps: coverInputProps,
          puppeteerInstance: browser,
        });
        const tileIdx = tiles.length;
        const coverStillTmpPath = path.join(
          tempStillsDir,
          `scene-${String(tileIdx + 1).padStart(2, '0')}.png`
        );
        await renderStill({
          composition: coverComposition,
          serveUrl,
          frame: 0,
          output: coverStillTmpPath,
          imageFormat: 'png',
          inputProps: coverInputProps,
          puppeteerInstance: browser,
        });
        const coverBuf = await readFile(coverStillTmpPath);
        tiles.push({
          index: tileIdx,
          id: `${(unit.reelCode ?? unit.reelId).toLowerCase()}-cover`,
          type: unit.cover.label ?? `${prefix}9:16 Editorial Cover`,
          midpointFrame: 0,
          timestampSec: 'COVER',
          imageDataUri: `data:image/png;base64,${coverBuf.toString('base64')}`,
        });

        if (mode === 'render') {
          const outCoverPath = path.join(outDir, `${unit.reelId}_cover.png`);
          await renderStill({
            composition: coverComposition,
            serveUrl,
            frame: 0,
            output: outCoverPath,
            imageFormat: 'png',
            inputProps: coverInputProps,
            puppeteerInstance: browser,
          });
          console.log(`[motion-engine] rendered-cover=${outCoverPath}`);
        }
      }

      // 2. Reel composition QA checkpoints & MP4 render
      const inputProps: ReelInputProps = { order: unit.subOrder, brand };
      const reelComposition = await selectComposition({
        serveUrl,
        id: 'StudioReel',
        inputProps,
        puppeteerInstance: browser,
      });
      compWidth = reelComposition.width;
      compHeight = reelComposition.height;

      const { items } = computeSceneTimeline(unit.subOrder.scenes ?? [], fps);

      for (const item of items) {
        if (
          item.scene.type === 'custom' &&
          item.scene.qaCheckpoints &&
          item.scene.qaCheckpoints.length > 0
        ) {
          const sceneEndFrame = item.startFrame + item.durationInFrames - 1;
          for (const cp of item.scene.qaCheckpoints) {
            const cpFrame = Math.min(
              sceneEndFrame,
              Math.max(item.startFrame, item.startFrame + Math.round(cp.atSecond * fps))
            );
            const tileIdx = tiles.length;
            const stillPath = path.join(
              tempStillsDir,
              `scene-${String(tileIdx + 1).padStart(2, '0')}.png`
            );
            await renderStill({
              composition: reelComposition,
              serveUrl,
              frame: cpFrame,
              output: stillPath,
              imageFormat: 'png',
              inputProps,
              puppeteerInstance: browser,
            });
            const pngBuf = await readFile(stillPath);
            tiles.push({
              index: tileIdx,
              id: cp.id,
              type: `${prefix}${cp.label ?? item.scene.type}`,
              midpointFrame: cpFrame,
              timestampSec: (cpFrame / fps).toFixed(2),
              imageDataUri: `data:image/png;base64,${pngBuf.toString('base64')}`,
            });
          }
          continue;
        }

        const tileIdx = tiles.length;
        const stillPath = path.join(
          tempStillsDir,
          `scene-${String(tileIdx + 1).padStart(2, '0')}.png`
        );
        await renderStill({
          composition: reelComposition,
          serveUrl,
          frame: item.midpointFrame,
          output: stillPath,
          imageFormat: 'png',
          inputProps,
          puppeteerInstance: browser,
        });
        const pngBuf = await readFile(stillPath);
        tiles.push({
          index: tileIdx,
          id: item.scene.id,
          type: `${prefix}${item.scene.type}`,
          midpointFrame: item.midpointFrame,
          timestampSec: (item.midpointFrame / fps).toFixed(2),
          imageDataUri: `data:image/png;base64,${pngBuf.toString('base64')}`,
        });
      }

      if (mode === 'render') {
        const frameRange = parseFrameRange();
        const mp4Path = path.join(outDir, `${unit.reelId}.mp4`);
        await renderMedia({
          composition: reelComposition,
          serveUrl,
          codec: 'h264',
          outputLocation: mp4Path,
          inputProps,
          puppeteerInstance: browser,
          ...(frameRange ? { frameRange } : {}),
        });
        console.log(`[motion-engine] rendered-mp4=${mp4Path}`);
      }
    }

    const qaGridProps: QaGridProps = {
      orderId: order.orderId,
      brandId: primaryBrand.brandId,
      divisionId: primaryBrand.divisionId,
      locale: primaryBrand.locale,
      direction: primaryBrand.direction,
      fps,
      width: compWidth,
      height: compHeight,
      tiles,
    };

    const qaComposition = await selectComposition({
      serveUrl,
      id: 'MotionQaGrid',
      inputProps: qaGridProps,
      puppeteerInstance: browser,
    });

    await renderStill({
      composition: qaComposition,
      serveUrl,
      frame: 0,
      output: qaGridPath,
      imageFormat: 'png',
      inputProps: qaGridProps,
      puppeteerInstance: browser,
    });

    console.log(`[motion-engine] qa-stills=${qaGridPath}`);
  } finally {
    await rm(tempStillsDir, { recursive: true, force: true });
    await browser.close({ silent: true });
  }
}

main().catch((err) => {
  console.error(
    `[motion-engine] error: ${err instanceof Error ? err.stack ?? err.message : String(err)}`
  );
  process.exit(1);
});
