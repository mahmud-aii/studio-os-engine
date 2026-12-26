import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const FILES_DIR = path.join(REPO_ROOT, 'packages', 'shared-fonts', 'files');

const FONT_SOURCES = [
  // Cairo Variable (Arabic, Latin-Ext, Latin)
  {
    file: 'cairo-arabic-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/cairo@5.3.1/files/cairo-arabic-wght-normal.woff2',
  },
  {
    file: 'cairo-latin-ext-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/cairo@5.3.1/files/cairo-latin-ext-wght-normal.woff2',
  },
  {
    file: 'cairo-latin-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/cairo@5.3.1/files/cairo-latin-wght-normal.woff2',
  },
  // Vazirmatn Variable (Arabic, Latin-Ext, Latin)
  {
    file: 'vazirmatn-arabic-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/vazirmatn@5.3.1/files/vazirmatn-arabic-wght-normal.woff2',
  },
  {
    file: 'vazirmatn-latin-ext-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/vazirmatn@5.3.1/files/vazirmatn-latin-ext-wght-normal.woff2',
  },
  {
    file: 'vazirmatn-latin-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/vazirmatn@5.3.1/files/vazirmatn-latin-wght-normal.woff2',
  },
  // IBM Plex Sans Arabic (400, 500, 600, 700 across Arabic, Latin-Ext, Latin)
  ...[400, 500, 600, 700].flatMap((weight) =>
    ['arabic', 'latin-ext', 'latin'].map((subset) => ({
      file: `ibm-plex-sans-arabic-${subset}-${weight}-normal.woff2`,
      url: `https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans-arabic@5.3.1/files/ibm-plex-sans-arabic-${subset}-${weight}-normal.woff2`,
    }))
  ),
  // Plus Jakarta Sans Variable (Latin-Ext, Latin)
  {
    file: 'plus-jakarta-sans-latin-ext-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/plus-jakarta-sans@5.3.1/files/plus-jakarta-sans-latin-ext-wght-normal.woff2',
  },
  {
    file: 'plus-jakarta-sans-latin-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/plus-jakarta-sans@5.3.1/files/plus-jakarta-sans-latin-wght-normal.woff2',
  },
  // JetBrains Mono Variable (Latin-Ext, Latin)
  {
    file: 'jetbrains-mono-latin-ext-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/jetbrains-mono@5.3.1/files/jetbrains-mono-latin-ext-wght-normal.woff2',
  },
  {
    file: 'jetbrains-mono-latin-wght-normal.woff2',
    url: 'https://cdn.jsdelivr.net/npm/@fontsource-variable/jetbrains-mono@5.3.1/files/jetbrains-mono-latin-wght-normal.woff2',
  },
];

function isValidWoff2(buffer) {
  return buffer.length > 512 && buffer.subarray(0, 4).toString('ascii') === 'wOF2';
}

async function fileReady(filePath) {
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size < 512) return false;
    const data = await readFile(filePath);
    return isValidWoff2(data);
  } catch {
    return false;
  }
}

async function main() {
  const force = process.argv.includes('--force');
  await mkdir(FILES_DIR, { recursive: true });

  let downloaded = 0;
  let verified = 0;

  for (const item of FONT_SOURCES) {
    const dest = path.join(FILES_DIR, item.file);
    if (!force && (await fileReady(dest))) {
      verified += 1;
      continue;
    }

    const res = await fetch(item.url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${item.url}: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (!isValidWoff2(buf)) {
      throw new Error(`Invalid WOFF2 signature received for ${item.file}`);
    }

    await writeFile(dest, buf);
    downloaded += 1;
    console.log(`[fonts:fetch] downloaded ${item.file} (${buf.length} bytes)`);
  }

  console.log(
    `[fonts:fetch] complete: ${downloaded} downloaded, ${verified} verified (${FONT_SOURCES.length} total)`
  );
}

main().catch((err) => {
  console.error(`[fonts:fetch] error: ${err.message}`);
  process.exit(1);
});
