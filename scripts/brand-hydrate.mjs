import { spawnSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveBrandsRoot } from './lib/brand-meta.mjs';
import {
  createDriveClient,
  getDriveRoot,
  getRemoteName,
  isRcloneConfigured,
} from './lib/drive-client.mjs';
import {
  REPO_ROOT,
  assertCleanVectorSvg,
  createAjv,
  fileExists,
  parseCliArgs,
  readJson,
} from './order-check.mjs';

const SLUG_RE = /^(_demo|[a-z0-9]+(-[a-z0-9]+)*)$/;

export async function validateHydratedBrand(brandSlug) {
  const brandDir = path.join(resolveBrandsRoot(), brandSlug);
  const tokensPath = path.join(brandDir, 'tokens.json');
  if (!(await fileExists(tokensPath))) {
    throw new Error(`Hydrated brand tokens missing for slug (${brandSlug})`);
  }

  const ajv = createAjv();
  const [tokens, tokensSchema] = await Promise.all([
    readJson(tokensPath),
    readJson(path.join(REPO_ROOT, 'schemas', 'brand-tokens.schema.json')),
  ]);
  const validate = ajv.compile(tokensSchema);
  if (!validate(tokens)) {
    throw new Error(
      `Hydrated brand tokens failed schema (${brandSlug}): ${ajv.errorsText(validate.errors)}`
    );
  }

  for (const gl of Object.values(tokens.glossary || {})) {
    for (const key of ['logo', 'logoOnDark', 'logoOnLight', 'mark', 'markOnLight']) {
      if (gl?.[key]) {
        const logoAbs = path.join(brandDir, gl[key]);
        if (!(await fileExists(logoAbs))) {
          throw new Error(`Hydrated SVG missing: ${gl[key]}`);
        }
        await assertCleanVectorSvg(logoAbs);
      }
    }
  }
  for (const div of Object.values(tokens.divisions || {})) {
    for (const gl of Object.values(div.glossary || {})) {
      for (const key of ['logo', 'logoOnDark', 'logoOnLight', 'mark', 'markOnLight']) {
        if (gl?.[key]) {
          const logoAbs = path.join(brandDir, gl[key]);
          if (!(await fileExists(logoAbs))) {
            throw new Error(`Hydrated division SVG missing: ${gl[key]}`);
          }
          await assertCleanVectorSvg(logoAbs);
        }
      }
    }
  }
  return tokens;
}

export async function hydrateBrandPack(brandSlug, { force = false } = {}) {
  const slug = String(brandSlug || '').trim();
  if (!SLUG_RE.test(slug)) {
    throw new Error(`Invalid brand slug format`);
  }
  const targetDir = path.join(resolveBrandsRoot(), slug);
  if (!force && (await fileExists(path.join(targetDir, 'tokens.json')))) {
    await validateHydratedBrand(slug);
    return { slug, status: 'cached' };
  }

  await mkdir(path.join(targetDir, 'logos'), { recursive: true });
  const remote = getRemoteName();
  const rcloneState = isRcloneConfigured(remote);

  if (rcloneState.ready) {
    const driveRoot = getDriveRoot(remote);
    const res = spawnSync(
      'rclone',
      [
        'copy',
        `${driveRoot}/00-BRANDS/${slug}`,
        targetDir,
        '--exclude',
        '.*',
        '--transfers',
        '8',
        '--tpslimit',
        '8',
        '--retries',
        '5',
      ],
      { encoding: 'utf8' }
    );
    if (res.status !== 0) {
      throw new Error(`Failed to hydrate brand pack from 00-BRANDS via rclone (exit ${res.status})`);
    }
  } else {
    const drive = createDriveClient({ preferRclone: false });
    await drive.downloadDir(`00-BRANDS/${slug}`, targetDir);
    await drive.downloadDir(`00-BRANDS/${slug}/logos`, path.join(targetDir, 'logos'));
  }

  await validateHydratedBrand(slug);
  return { slug, status: 'hydrated' };
}

async function main() {
  const { args } = parseCliArgs();
  const rawList = String(args.brands || args.brand || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (rawList.length === 0) {
    throw new Error('Usage: pnpm brand:pull -- --brand=<slug> [--force]');
  }

  const force = Boolean(args.force);
  let idx = 0;
  for (const slug of rawList) {
    idx += 1;
    const res = await hydrateBrandPack(slug, { force });
    console.log(`[brand-pack #${idx}] OK (${res.status})`);
  }
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[brand:pull] FAIL: ${err.message}`);
    process.exit(1);
  });
}
