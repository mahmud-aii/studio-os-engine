import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildBrandPayload,
  extractSavedOverridesFromHtml,
  getCloudHubConfig,
  inspectMonthOnCloudHub,
  mergeOverridesByTimestamp,
  pingCloudHub,
  pruneManifestsOnCloudHub,
  pullOverridesFromCloudHub,
  pushBrandToCloudHub,
  pushManifestToCloudHub,
  seedOverridesToCloudHub,
} from './lib/cloud-hub-client.mjs';
import { isIgnoredDeliveryName } from './lib/delivery-naming.mjs';
import { createDriveClient } from './lib/drive-client.mjs';
import {
  buildCanonicalCloudManifests,
  deduplicateHubManifestItems,
  mediaCategoryRank,
  remapSavedOverrides,
  syncCanonicalCatalogToCloudHub,
} from './lib/hub-canonical.mjs';
import { REPO_ROOT, fileExists, parseCliArgs, readJson } from './order-check.mjs';

export {
  buildBrandPayload,
  buildCanonicalCloudManifests,
  deduplicateHubManifestItems,
  getCloudHubConfig,
  inspectMonthOnCloudHub,
  mergeOverridesByTimestamp,
  pingCloudHub,
  pruneManifestsOnCloudHub,
  pullOverridesFromCloudHub,
  pushBrandToCloudHub,
  pushManifestToCloudHub,
  remapSavedOverrides,
  seedOverridesToCloudHub,
  syncCanonicalCatalogToCloudHub,
};

function sortManifestsNatural(manifests) {
  return [...manifests].sort((a, b) => {
    const diff = mediaCategoryRank(a.category) - mediaCategoryRank(b.category);
    if (diff !== 0) return diff;
    return String(a.folderCode || a.code || '').localeCompare(
      String(b.folderCode || b.code || ''),
      undefined,
      { numeric: true }
    );
  });
}

async function listLocalBrandSlugs() {
  const brandsRoot = path.join(REPO_ROOT, 'brands');
  const entries = await readdir(brandsRoot, { withFileTypes: true });
  const slugs = [];
  for (const e of entries) {
    if (!e.isDirectory() || isIgnoredDeliveryName(e.name)) continue;
    if (await fileExists(path.join(brandsRoot, e.name, 'tokens.json'))) {
      slugs.push(e.name);
    }
  }
  return slugs.sort();
}

export async function syncBrandMonth({ cfg, drive, brand, deliveryMonth, refresh = false }) {
  const workDir = path.join(REPO_ROOT, '.cache', 'hub-work', brand, deliveryMonth);
  const manifestsDir = path.join(workDir, 'manifests');
  const monthRelPath = `02-DELIVERIES/${brand}/${deliveryMonth}`;

  // Capture Drive ModTime & filter out _superseded-tests, _archive, _*, and .*
  const driveManifestEntries = (await drive.lsJson(`${monthRelPath}/manifests`)).filter(
    (e) => !e.isDir && e.name.endsWith('.json') && !isIgnoredDeliveryName(e.name)
  );
  const manifestMetaByFile = new Map(driveManifestEntries.map((e) => [e.name, e]));

  let hasLocalManifests = false;
  if (!refresh && (await fileExists(manifestsDir))) {
    const existing = (await readdir(manifestsDir)).filter(
      (f) => f.endsWith('.json') && !isIgnoredDeliveryName(f)
    );
    hasLocalManifests = existing.length > 0;
  }

  if (!hasLocalManifests) {
    await rm(manifestsDir, { recursive: true, force: true });
    await mkdir(manifestsDir, { recursive: true });
    const downloaded = await drive.downloadDir(`${monthRelPath}/manifests`, manifestsDir);
    if (downloaded.length === 0) {
      throw new Error(
        `No manifest JSON files found locally or on Drive at ${monthRelPath}/manifests`
      );
    }
  }

  const manifestFiles = (await readdir(manifestsDir))
    .filter((f) => f.endsWith('.json') && !isIgnoredDeliveryName(f))
    .sort();
  const manifests = [];
  for (const mf of manifestFiles) {
    const parsed = await readJson(path.join(manifestsDir, mf));
    parsed.__manifestFile = mf;
    manifests.push(parsed);
  }
  const sortedManifests = sortManifestsNatural(manifests);

  let driveOverrides = {};
  const existingHubPath = path.join(workDir, 'existing-publishing-hub.html');
  if (refresh || !(await fileExists(existingHubPath))) {
    await drive.downloadFile(`${monthRelPath}/publishing-hub.html`, existingHubPath);
  }
  if (await fileExists(existingHubPath)) {
    const htmlText = await readFile(existingHubPath, 'utf8');
    driveOverrides = extractSavedOverridesFromHtml(htmlText);
  }

  return syncCanonicalCatalogToCloudHub({
    cfg,
    drive,
    brand,
    deliveryMonth,
    manifests: sortedManifests,
    manifestMetaByFile,
    driveOverrides,
    logPrefix: '[hub:sync]',
  });
}

async function main() {
  const { args } = parseCliArgs();
  const cfg = getCloudHubConfig();

  if (!cfg.enabled) {
    throw new Error(
      'Missing HUB_API_URL or HUB_SYNC_TOKEN. Set them in environment or .env before running hub:sync.'
    );
  }

  if (args.ping) {
    const ping = await pingCloudHub(cfg);
    console.log(`[hub:sync] ping OK: ${JSON.stringify(ping)}`);
    return;
  }

  if (args.inspect) {
    const brand = String(args.brand || '').trim();
    const deliveryMonth = String(args.month || '').trim();
    if (!brand || !/^\d{4}-(0[1-9]|1[0-2])$/.test(deliveryMonth)) {
      throw new Error('Usage with --inspect: pnpm hub:sync -- --inspect --brand=<slug> --month=<YYYY-MM>');
    }
    const res = await inspectMonthOnCloudHub(cfg, { brand, deliveryMonth });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  const refresh = Boolean(args.refresh);
  const drive = createDriveClient({ preferRclone: true });

  if (args.all) {
    const localBrands = await listLocalBrandSlugs();
    for (const b of localBrands) {
      const payload = await buildBrandPayload(b);
      await pushBrandToCloudHub(cfg, payload);
      console.log(`[hub:sync] synced brand profile: ${b}`);
    }

    const delivBrands = (await drive.lsJson('02-DELIVERIES')).filter(
      (e) => e.isDir && !isIgnoredDeliveryName(e.name)
    );
    const results = [];
    for (const bEntry of delivBrands) {
      const monthDirs = (await drive.lsJson(`02-DELIVERIES/${bEntry.name}`)).filter(
        (m) => m.isDir && /^\d{4}-(0[1-9]|1[0-2])$/.test(m.name)
      );
      for (const mEntry of monthDirs) {
        results.push(
          await syncBrandMonth({
            cfg,
            drive,
            brand: bEntry.name,
            deliveryMonth: mEntry.name,
            refresh,
          })
        );
      }
    }
    console.log(
      `[hub:sync] --all complete: ${results.length} month(s) synced, ${results.reduce((s, r) => s + r.itemCount, 0)} total canonical item(s).`
    );
    return;
  }

  const brand = String(args.brand || '').trim();
  const deliveryMonth = String(args.month || '').trim();
  if (!brand || !/^\d{4}-(0[1-9]|1[0-2])$/.test(deliveryMonth)) {
    throw new Error(
      'Usage:\n  pnpm hub:sync -- --ping\n  pnpm hub:sync -- --inspect --brand=<slug> --month=<YYYY-MM>\n  pnpm hub:sync -- --brand=<slug> --month=<YYYY-MM> [--refresh]\n  pnpm hub:sync -- --all [--refresh]'
    );
  }

  const res = await syncBrandMonth({ cfg, drive, brand, deliveryMonth, refresh });
  console.log(
    `[hub:sync] synced ${res.brand}/${res.deliveryMonth} (apiVersion=${res.apiVersion}): ${res.manifestCount} canonical manifest(s), ${res.itemCount} canonical item(s), pruned=${res.prunedFolderCodes.length}, emptiedLegacy=${res.emptiedLegacyCodes.length}.`
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main().catch((err) => {
    console.error(`[hub:sync] error: ${err.message}`);
    process.exit(1);
  });
}
