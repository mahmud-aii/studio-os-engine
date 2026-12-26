import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const MIME_MAP: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.html': 'text/html; charset=utf-8',
};

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] ?? 'application/octet-stream';
}

async function fileExists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

export async function launchRetinaBrowser(): Promise<Browser> {
  const launchArgs = ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'];
  try {
    return await chromium.launch({ headless: true, args: launchArgs });
  } catch (err) {
    const systemChrome = '/usr/bin/google-chrome';
    if (await fileExists(systemChrome)) {
      return await chromium.launch({
        headless: true,
        executablePath: systemChrome,
        args: launchArgs,
      });
    }
    throw err;
  }
}

let cachedInlineSvgFontCss: string | null = null;

async function getInlineSvgFontCss(sharedFontsDir: string): Promise<string> {
  if (cachedInlineSvgFontCss !== null) {
    return cachedInlineSvgFontCss;
  }

  const filesDir = path.join(sharedFontsDir, 'files');
  const rules: string[] = [];

  const arabicRange =
    'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC';
  const latinExtRange =
    'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020';
  const latinRange =
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2212,U+FEFF,U+FFFD';

  const specs: Array<{ family: string; weight: string; file: string; range: string }> = [
    {
      family: 'IBM Plex Sans Arabic',
      weight: '600',
      file: 'ibm-plex-sans-arabic-arabic-600-normal.woff2',
      range: arabicRange,
    },
    {
      family: 'IBM Plex Sans Arabic',
      weight: '600',
      file: 'ibm-plex-sans-arabic-latin-ext-600-normal.woff2',
      range: latinExtRange,
    },
    {
      family: 'IBM Plex Sans Arabic',
      weight: '600',
      file: 'ibm-plex-sans-arabic-latin-600-normal.woff2',
      range: latinRange,
    },
    {
      family: 'IBM Plex Sans Arabic',
      weight: '700',
      file: 'ibm-plex-sans-arabic-arabic-700-normal.woff2',
      range: arabicRange,
    },
    {
      family: 'IBM Plex Sans Arabic',
      weight: '700',
      file: 'ibm-plex-sans-arabic-latin-ext-700-normal.woff2',
      range: latinExtRange,
    },
    {
      family: 'IBM Plex Sans Arabic',
      weight: '700',
      file: 'ibm-plex-sans-arabic-latin-700-normal.woff2',
      range: latinRange,
    },
    {
      family: 'Plus Jakarta Sans',
      weight: '200 800',
      file: 'plus-jakarta-sans-latin-ext-wght-normal.woff2',
      range: latinExtRange,
    },
    {
      family: 'Plus Jakarta Sans',
      weight: '200 800',
      file: 'plus-jakarta-sans-latin-wght-normal.woff2',
      range: latinRange,
    },
  ];

  for (const spec of specs) {
    try {
      const buf = await readFile(path.join(filesDir, spec.file));
      const b64 = buf.toString('base64');
      rules.push(
        `@font-face{font-family:'${spec.family}';font-style:normal;font-weight:${spec.weight};font-display:block;src:url('data:font/woff2;base64,${b64}') format('woff2');unicode-range:${spec.range};}`
      );
    } catch {
      // Skip optional font subset if absent locally
    }
  }

  cachedInlineSvgFontCss = rules.join(' ');
  return cachedInlineSvgFontCss;
}

async function normalizeServedBrandSvg(raw: Buffer, sharedFontsDir: string): Promise<Buffer> {
  let svg = raw.toString('utf8');

  if (/@import\s+url\([^)]*fonts\.googleapis\.com[^)]*\)\s*;?/i.test(svg)) {
    const inlineCss = await getInlineSvgFontCss(sharedFontsDir);
    svg = svg.replace(/@import\s+url\([^)]*fonts\.googleapis\.com[^)]*\)\s*;?/gi, inlineCss);
  }

  svg = svg.replace(/<svg\b([^>]*)>/i, (full, attrs: string) => {
    const hasWidth = /\bwidth\s*=/i.test(attrs);
    const hasHeight = /\bheight\s*=/i.test(attrs);
    if (hasWidth && hasHeight) return full;
    const vbMatch = attrs.match(
      /\bviewBox\s*=\s*["']\s*[-+]?\d*\.?\d+(?:[,\s]+)[-+]?\d*\.?\d+(?:[,\s]+)([-+]?\d*\.?\d+)(?:[,\s]+)([-+]?\d*\.?\d+)\s*["']/i
    );
    if (!vbMatch) return full;
    const extra = `${hasWidth ? '' : ` width="${vbMatch[1]}"`}${hasHeight ? '' : ` height="${vbMatch[2]}"`}`;
    return `<svg${attrs}${extra}>`;
  });

  return Buffer.from(svg, 'utf8');
}

export async function createStudioContext(
  browser: Browser,
  repoRoot: string,
  viewport: { width: number; height: number }
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
  });

  const sharedFontsDir = path.resolve(repoRoot, 'packages', 'shared-fonts');
  const brandsDir = path.resolve(repoRoot, 'brands');
  const mediaDir = path.resolve(repoRoot, '.cache', 'media');

  await context.route('http://studio.local/**', async (route) => {
    const url = new URL(route.request().url());
    const pathname = decodeURIComponent(url.pathname);

    let rootBase: string | null = null;
    let relPath = '';

    if (pathname.startsWith('/fonts/')) {
      rootBase = sharedFontsDir;
      relPath = pathname.slice('/fonts/'.length);
    } else if (pathname.startsWith('/brands/')) {
      rootBase = brandsDir;
      relPath = pathname.slice('/brands/'.length);
    } else if (pathname.startsWith('/media/')) {
      rootBase = mediaDir;
      relPath = pathname.slice('/media/'.length);
    }

    if (!rootBase || relPath.includes('..')) {
      await route.fulfill({ status: 404, body: 'Not found' });
      return;
    }

    const absPath = path.resolve(rootBase, relPath);
    if (!absPath.startsWith(rootBase + path.sep) && absPath !== rootBase) {
      await route.fulfill({ status: 403, body: 'Forbidden' });
      return;
    }

    let resolvedPath = absPath;
    if (rootBase === mediaDir && !(await fileExists(resolvedPath))) {
      const ext = path.extname(resolvedPath).toLowerCase();
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        const stem = resolvedPath.slice(0, -ext.length);
        for (const candidateExt of ['.png', '.jpg', '.jpeg', '.webp']) {
          if (candidateExt === ext) continue;
          const candidate = `${stem}${candidateExt}`;
          if (await fileExists(candidate)) {
            resolvedPath = candidate;
            break;
          }
        }
      }
    }

    try {
      let body: Buffer = await readFile(resolvedPath);
      if (rootBase === brandsDir && resolvedPath.toLowerCase().endsWith('.svg')) {
        body = await normalizeServedBrandSvg(body, sharedFontsDir);
      }
      await route.fulfill({
        status: 200,
        contentType: getMimeType(resolvedPath),
        body,
      });
    } catch {
      await route.fulfill({ status: 404, body: 'Asset not found' });
    }
  });

  return context;
}

export async function loadHtmlReady(page: Page, html: string): Promise<void> {
  await page.setContent(html, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener('load', () => resolve(), { once: true });
              img.addEventListener('error', () => resolve(), { once: true });
            })
      )
    );
  });
}
