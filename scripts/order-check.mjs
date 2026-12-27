import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..');

export function parseCliArgs(argv = process.argv.slice(2)) {
  const args = {};
  const positional = [];
  const cleaned = argv.filter((item) => item !== '--');

  for (let i = 0; i < cleaned.length; i++) {
    const token = cleaned[i];
    if (!token.startsWith('--')) {
      positional.push(token);
      continue;
    }
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      const key = token.slice(2, eqIdx);
      args[key] = token.slice(eqIdx + 1);
    } else {
      const key = token.slice(2);
      const next = cleaned[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i += 1;
      } else {
        args[key] = true;
      }
    }
  }

  return { args, positional };
}

export async function fileExists(targetPath) {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function readJson(targetPath) {
  const raw = await readFile(targetPath, 'utf8');
  return JSON.parse(raw);
}

export function createAjv() {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  return ajv;
}

export async function assertCleanVectorSvg(svgPath) {
  const content = await readFile(svgPath, 'utf8');
  if (!/<svg[\s>]/i.test(content)) {
    throw new Error(`Invalid SVG file (missing <svg> root): ${svgPath}`);
  }
  if (/<script[\s>]/i.test(content)) {
    throw new Error(`Forbidden <script> inside SVG: ${svgPath}`);
  }
  if (/<image[\s>]/i.test(content) || /data:image\/(png|jpeg|jpg|webp)/i.test(content)) {
    throw new Error(`Zero-Binary violation: raster <image> embedded inside SVG ${svgPath}`);
  }
}

const EMBEDDED_MEDIA_PATH_RE =
  /^(images|audio|videos|sfx)\/(?!.*\.\.)[^\s]+\.(png|jpg|jpeg|webp|wav|mp3|m4a|aac|ogg|mp4|mov|webm)$/i;

function collectNestedMediaStrings(value, targetSet) {
  if (!value) return;
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(/\\/g, '/');
    if (EMBEDDED_MEDIA_PATH_RE.test(trimmed)) {
      targetSet.add(trimmed);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectNestedMediaStrings(item, targetSet);
    return;
  }
  if (typeof value === 'object') {
    for (const v of Object.values(value)) collectNestedMediaStrings(v, targetSet);
  }
}

export function extractOrderMediaPaths(engine, order) {
  const paths = new Set();
  if (engine === 'visual') {
    if (order.mode === 'social-batch') {
      for (const item of order.items ?? []) {
        if (item.kind !== 'seamless-carousel' && item.kind !== 'brand-book' && item.media) {
          paths.add(item.media);
        }
        if (item.kind === 'seamless-carousel') {
          for (const slide of item.slides ?? []) {
            if (slide.media) paths.add(slide.media);
          }
        }
        if (item.props) collectNestedMediaStrings(item.props, paths);
      }
    }
  } else if (engine === 'motion') {
    if (order.audio?.bgm?.src) paths.add(order.audio.bgm.src);
    if (order.audio?.voiceover?.src) paths.add(order.audio.voiceover.src);
    if (order.cover) collectNestedMediaStrings(order.cover, paths);
    for (const scene of order.scenes ?? []) {
      if (scene.media) paths.add(scene.media);
      if (scene.voiceover?.src) paths.add(scene.voiceover.src);
      if (scene.props) collectNestedMediaStrings(scene.props, paths);
      if (scene.type === 'signature-hybrid-reel' || scene.type === 'signature-cover') {
        collectNestedMediaStrings(scene, paths);
        if (scene.type === 'signature-hybrid-reel' && scene.foley?.enabled !== false) {
          paths.add('sfx/cotton_page_turn.wav');
          paths.add('sfx/swiss_escapement_tick.wav');
          paths.add('sfx/brass_legal_seal.wav');
        }
      }
    }
    for (const reel of order.reels ?? []) {
      if (reel.audio?.bgm?.src) paths.add(reel.audio.bgm.src);
      if (reel.audio?.voiceover?.src) paths.add(reel.audio.voiceover.src);
      if (reel.cover) collectNestedMediaStrings(reel.cover, paths);
      for (const scene of reel.scenes ?? []) {
        if (scene.media) paths.add(scene.media);
        if (scene.voiceover?.src) paths.add(scene.voiceover.src);
        if (scene.props) collectNestedMediaStrings(scene.props, paths);
        if (scene.type === 'signature-hybrid-reel' || scene.type === 'signature-cover') {
          collectNestedMediaStrings(scene, paths);
          if (scene.type === 'signature-hybrid-reel' && scene.foley?.enabled !== false) {
            paths.add('sfx/cotton_page_turn.wav');
            paths.add('sfx/swiss_escapement_tick.wav');
            paths.add('sfx/brass_legal_seal.wav');
          }
        }
      }
    }
  }
  return Array.from(paths);
}

export async function validateOrderForEngine(engine) {
  const activeDir = path.join(REPO_ROOT, 'orders', 'active', engine);
  const orderPath = path.join(activeDir, 'order.json');
  if (!(await fileExists(orderPath))) {
    throw new Error(`No active order found at ${orderPath}`);
  }

  const ajv = createAjv();
  const orderSchemaPath = path.join(REPO_ROOT, 'schemas', `${engine}.schema.json`);
  const tokensSchemaPath = path.join(REPO_ROOT, 'schemas', 'brand-tokens.schema.json');

  const [order, orderSchema, tokensSchema] = await Promise.all([
    readJson(orderPath),
    readJson(orderSchemaPath),
    readJson(tokensSchemaPath),
  ]);

  const validateOrder = ajv.compile(orderSchema);
  if (!validateOrder(order)) {
    throw new Error(
      `Schema validation failed for ${engine}/order.json:\n${ajv.errorsText(validateOrder.errors, { separator: '\n' })}`
    );
  }

  const brandDir = path.join(REPO_ROOT, 'brands', order.brand);
  const tokensPath = path.join(brandDir, 'tokens.json');
  if (!(await fileExists(tokensPath))) {
    throw new Error(`Brand "${order.brand}" not found at ${tokensPath}`);
  }

  const tokens = await readJson(tokensPath);
  const validateTokens = ajv.compile(tokensSchema);
  if (!validateTokens(tokens)) {
    throw new Error(
      `Brand tokens validation failed for "${order.brand}":\n${ajv.errorsText(validateTokens.errors, { separator: '\n' })}`
    );
  }

  if (!tokens.supportedLocales.includes(order.locale)) {
    throw new Error(
      `Locale "${order.locale}" is not in supportedLocales for brand "${order.brand}"`
    );
  }

  const baseGlossary = tokens.glossary[order.locale];
  if (!baseGlossary) {
    throw new Error(`Glossary entry for locale "${order.locale}" missing in brand "${order.brand}"`);
  }

  let resolvedLogo = baseGlossary.logo;
  if (order.division) {
    const div = tokens.divisions?.[order.division];
    if (!div) {
      throw new Error(
        `Division "${order.division}" does not exist in brand "${order.brand}"`
      );
    }
    const divLogo = div.glossary?.[order.locale]?.logo;
    if (divLogo) resolvedLogo = divLogo;
  }

  const absLogoPath = path.join(brandDir, resolvedLogo);
  if (!(await fileExists(absLogoPath))) {
    throw new Error(`Resolved logo SVG missing: ${absLogoPath}`);
  }
  await assertCleanVectorSvg(absLogoPath);

  if (engine === 'visual' && order.mode === 'social-batch') {
    for (const item of order.items ?? []) {
      if (item.component) {
        const compPath = path.join(activeDir, item.component);
        if (!(await fileExists(compPath))) {
          throw new Error(`Bespoke visual component missing: ${compPath}`);
        }
      }
    }
  }

  if (engine === 'motion') {
    const checkComponent = async (compName, label) => {
      if (String(compName).startsWith('built-in:')) {
        return;
      }
      const compPath = path.join(activeDir, compName);
      if (!(await fileExists(compPath))) {
        throw new Error(`${label} component missing: ${compPath}`);
      }
    };
    if (order.cover?.component) {
      await checkComponent(order.cover.component, 'Cover');
    }
    for (const scene of order.scenes ?? []) {
      if (scene.type === 'custom') {
        await checkComponent(scene.component, 'Custom scene');
      }
    }
    for (const reel of order.reels ?? []) {
      if (reel.cover?.component) {
        await checkComponent(reel.cover.component, `Reel ${reel.code} cover`);
      }
      for (const scene of reel.scenes ?? []) {
        if (scene.type === 'custom') {
          await checkComponent(scene.component, `Reel ${reel.code} custom scene`);
        }
      }
    }
  }

  const mediaRoot = path.join(REPO_ROOT, '.cache', 'media');
  const mediaPaths = extractOrderMediaPaths(engine, order);
  for (const relMedia of mediaPaths) {
    const absMedia = path.resolve(mediaRoot, relMedia);
    if (!absMedia.startsWith(mediaRoot + path.sep) || !(await fileExists(absMedia))) {
      throw new Error(
        `Referenced media asset missing in .cache/media/: ${relMedia} (run pnpm media:pull)`
      );
    }
  }

  return { engine, order, tokens, mediaPaths };
}

export async function detectActiveEngines() {
  const active = [];
  for (const eng of ['visual', 'motion']) {
    if (await fileExists(path.join(REPO_ROOT, 'orders', 'active', eng, 'order.json'))) {
      active.push(eng);
    }
  }
  return active;
}

async function main() {
  const { args } = parseCliArgs();

  if (args['all-brands']) {
    const { readdir } = await import('node:fs/promises');
    const ajv = createAjv();
    const tokensSchema = await readJson(path.join(REPO_ROOT, 'schemas', 'brand-tokens.schema.json'));
    const validateTokens = ajv.compile(tokensSchema);
    const brandsDir = path.join(REPO_ROOT, 'brands');
    const entries = await readdir(brandsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const brandDir = path.join(brandsDir, entry.name);
      const tokens = await readJson(path.join(brandDir, 'tokens.json'));
      if (!validateTokens(tokens)) {
        throw new Error(
          `Brand "${entry.name}" failed schema:\n${ajv.errorsText(validateTokens.errors, { separator: '\n' })}`
        );
      }
      for (const loc of Object.keys(tokens.glossary)) {
        const logoPath = path.join(brandDir, tokens.glossary[loc].logo);
        if (!(await fileExists(logoPath))) {
          throw new Error(`Missing logo ${logoPath} for brand ${entry.name}`);
        }
        await assertCleanVectorSvg(logoPath);
      }
      if (tokens.divisions) {
        for (const [divSlug, div] of Object.entries(tokens.divisions)) {
          for (const [loc, gl] of Object.entries(div.glossary ?? {})) {
            if (gl?.logo) {
              const logoPath = path.join(brandDir, gl.logo);
              if (!(await fileExists(logoPath))) {
                throw new Error(`Missing division logo ${logoPath} (${entry.name}/${divSlug}/${loc})`);
              }
              await assertCleanVectorSvg(logoPath);
            }
          }
        }
      }
      console.log(`[order:check] brand=${entry.name} tokens=OK`);
    }
    return;
  }

  const targets =
    typeof args.engine === 'string' ? [args.engine] : await detectActiveEngines();

  if (targets.length === 0) {
    throw new Error(
      'No active orders found in orders/active/visual/order.json or orders/active/motion/order.json'
    );
  }

  for (const engine of targets) {
    if (engine !== 'visual' && engine !== 'motion') {
      throw new Error(`Unsupported engine "${engine}". Expected "visual" or "motion".`);
    }
    const res = await validateOrderForEngine(engine);
    console.log(
      `[order:check] PASS engine=${engine} orderId=${res.order.orderId} brand=${res.order.brand} locale=${res.order.locale} media=${res.mediaPaths.length}`
    );
  }
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[order:check] FAIL: ${err.message}`);
    process.exit(1);
  });
}
