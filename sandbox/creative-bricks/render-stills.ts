/**
 * Sandbox QA stills for Creative Grammar Bricks (Pack 1 + Pack 2).
 * Run from repo root: pnpm --filter @studio-os/motion-engine exec tsx ../../sandbox/creative-bricks/render-stills.ts
 * Output: .cache/previews/creative-bricks/*.png (git-ignored).
 */
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const ENGINE_DIR = path.join(REPO_ROOT, 'engines', 'motion-engine');
const engineRequire = createRequire(path.join(ENGINE_DIR, 'package.json'));

const { bundle } = engineRequire('@remotion/bundler') as typeof import('@remotion/bundler');
const { openBrowser, renderStill, selectComposition } = engineRequire(
  '@remotion/renderer'
) as typeof import('@remotion/renderer');

const STILLS: Record<string, number[]> = {
  CoDirectorDossier: [40, 120, 172, 203, 204],
  CoDirectorTechLtr: [120, 180],
  MonochromeCollage: [20, 100],
  MonochromeCollageArch: [100],
  SplitComparison: [10, 45, 145],
  SplitComparisonLtr: [45, 145],
  IrisPortal: [6, 24, 70],
  OpticalDefocus: [22, 26, 28, 40],
  EditorialMetaphorCreamAr: [75],
  EditorialMetaphorCharcoalAr: [75],
  EditorialMetaphorAccentEn: [75],
  MobilePullbackExecAr: [90, 236, 290],
  MobilePullbackKanbanEn: [120, 290],
  DualCardBeforeAfterAr: [30, 54, 110],
  DualCardBeforeAfterEn: [54, 110],
};

async function main(): Promise<void> {
  const outDir = path.join(REPO_ROOT, '.cache', 'previews', 'creative-bricks');
  const mediaDir = path.join(REPO_ROOT, '.cache', 'media');
  await mkdir(outDir, { recursive: true });
  await mkdir(mediaDir, { recursive: true });
  const editorialIndex = path.join(ENGINE_DIR, 'src', 'editorial', 'index.ts');

  const serveUrl = await bundle({
    entryPoint: path.join(__dirname, 'index.ts'),
    publicDir: mediaDir,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        modules: [path.join(ENGINE_DIR, 'node_modules'), ...(config.resolve?.modules ?? ['node_modules'])],
        extensionAlias: { '.js': ['.ts', '.tsx', '.js'] },
        alias: {
          ...(config.resolve?.alias ?? {}),
          '@motion-editorial': editorialIndex,
          '@studio-os/motion-engine/editorial': editorialIndex,
        },
      },
    }),
  });

  const browserExecutable =
    process.env.REMOTION_BROWSER_EXECUTABLE?.trim() ||
    (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
  const browser = await openBrowser('chrome', {
    browserExecutable,
    chromiumOptions: { disableWebSecurity: true },
  });

  try {
    const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
    for (const [id, frames] of Object.entries(STILLS)) {
      if (only && !only.split(',').includes(id)) continue;
      const composition = await selectComposition({
        serveUrl,
        id,
        inputProps: {},
        puppeteerInstance: browser,
      });
      for (const frame of frames) {
        const output = path.join(outDir, `${id}-f${String(frame).padStart(3, '0')}.png`);
        await renderStill({
          serveUrl,
          composition,
          frame,
          output,
          puppeteerInstance: browser,
        });
        console.log(`[creative-bricks] ${path.relative(REPO_ROOT, output)}`);
      }
    }
  } finally {
    await browser.close({ silent: true });
  }
}

main().catch((err) => {
  console.error(`[creative-bricks] error: ${(err as Error).message}`);
  process.exit(1);
});
