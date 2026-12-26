import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  BRAND_CONTACT_DEFAULTS,
  buildDivisionColorsMap,
  buildGoogleFontsHref,
  extractSavedOverridesFromHtml,
  getCloudHubConfig,
  mergeOverridesByTimestamp,
  pullOverridesFromCloudHub,
  resolveBrandContacts,
} from './lib/cloud-hub-client.mjs';
import {
  formatMotionFileNames,
  formatVisualFileName,
  isIgnoredDeliveryName,
  resolveDeliverySpec,
  resolveItemPostCode,
} from './lib/delivery-naming.mjs';
import { createDriveClient } from './lib/drive-client.mjs';
import {
  buildCanonicalCloudManifests,
  deduplicateHubManifestItems,
  mediaCategoryRank,
  remapSavedOverrides,
  syncCanonicalCatalogToCloudHub,
} from './lib/hub-canonical.mjs';
import {
  extractReelKeyframeDataUris,
  getVideoDurationSec,
  imageToWebpDataUri,
} from './lib/media-preview.mjs';
import {
  REPO_ROOT,
  detectActiveEngines,
  fileExists,
  parseCliArgs,
  readJson,
} from './order-check.mjs';

export {
  BRAND_CONTACT_DEFAULTS,
  buildCanonicalCloudManifests,
  buildDivisionColorsMap,
  buildGoogleFontsHref,
  deduplicateHubManifestItems,
  extractSavedOverridesFromHtml,
  remapSavedOverrides,
};

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export function formatArabicMonthLabel(yyyyMm) {
  const m = String(yyyyMm || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return yyyyMm;
  const year = m[1];
  const monthIdx = Number(m[2]) - 1;
  const arName = ARABIC_MONTHS[monthIdx] || m[2];
  return `${arName} ${year}`;
}

export function cleanHeadlineTitle(raw) {
  return String(raw || '')
    .replace(/<bdi[^>]*>/gi, '')
    .replace(/<\/bdi>/gi, '')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCaptionsMarkdown(mdText) {
  const result = new Map();
  if (!mdText) return result;
  const sections = String(mdText).split(/^##\s+/m).slice(1);
  for (const sec of sections) {
    const lines = sec.split(/\r?\n/);
    const heading = lines[0] || '';
    const codeMatch = heading.match(/`([^`]+)`/);
    if (!codeMatch) continue;
    const itemId = codeMatch[1].trim();
    const bodyLines = lines
      .slice(1)
      .filter((l) => !/^---+$/.test(l.trim()))
      .join('\n')
      .trim();
    if (bodyLines) result.set(itemId, bodyLines);
  }
  return result;
}

function resolveItemTheme(rawTheme) {
  if (rawTheme === 'light') return 'light';
  return 'dark';
}

function buildDriveFileMap(entries) {
  const map = new Map();
  for (const e of entries) {
    if (!e.isDir && e.name) {
      map.set(e.name, e.id);
    }
  }
  return map;
}

export async function buildOrderManifest({ drive, engine, order, stageDir = null, workDir }) {
  const spec = resolveDeliverySpec(engine, order);
  const manifestRelPath = `${spec.monthRelPath}/manifests/${spec.folderCode}.json`;

  // 1. Capture exact Drive Folder & File IDs AFTER upload
  const driveFolderId = await drive.getFolderId(spec.batchRelPath);
  const driveFiles = await drive.lsJson(spec.batchRelPath);
  const driveIdByName = buildDriveFileMap(driveFiles);
  if (!driveFolderId) {
    throw new Error(
      `Uploaded folder not found on Drive at "${spec.batchRelPath}" — upload deliverables before building manifest.`
    );
  }

  // 2. Preserve curated manifest fields if manifest already exists on Drive
  const prevManifestLocal = path.join(workDir, 'prev-manifest.json');
  let prevById = new Map();
  if (await drive.downloadFile(manifestRelPath, prevManifestLocal)) {
    try {
      const prevManifest = await readJson(prevManifestLocal);
      for (const prevItem of prevManifest.items ?? []) {
        prevById.set(prevItem.id, prevItem);
      }
    } catch {
      prevById = new Map();
    }
  }

  const localStageDir =
    stageDir || path.join(REPO_ROOT, '.cache', 'delivery-stage', engine, spec.folderCode);
  const stageMapPath = path.join(localStageDir, '.stage-map.json');
  const stageMap = (await fileExists(stageMapPath)) ? await readJson(stageMapPath) : null;

  const manifestItems = [];

  if (engine === 'visual' && order.mode === 'social-batch') {
    const captionsMdPath = path.join(REPO_ROOT, 'orders', 'active', 'visual', 'captions.md');
    const captionsFromMd = (await fileExists(captionsMdPath))
      ? parseCaptionsMarkdown(await readFile(captionsMdPath, 'utf8'))
      : new Map();

    const items = order.items ?? [];
    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const postCode = resolveItemPostCode(item.id, idx);
      const prev = prevById.get(item.id) || {};
      const stageEntry = stageMap?.items?.find((s) => s.itemId === item.id);

      const theme = item.theme || prev.theme || resolveItemTheme(item.themeVariant);
      const platforms =
        item.platforms || prev.platforms || ['instagram', 'facebook', 'linkedin'];
      const suggestedSlot = item.suggestedSlot || prev.suggestedSlot || '';
      const caption =
        item.caption || prev.caption || captionsFromMd.get(item.id) || '';

      if (item.kind === 'seamless-carousel') {
        const slides = item.slides ?? [];
        const manifestSlides = [];
        for (let sIdx = 0; sIdx < slides.length; sIdx++) {
          const slideNum = sIdx + 1;
          const fileName =
            stageEntry?.slides?.[sIdx]?.fileName ||
            formatVisualFileName({
              postCode,
              slideIndex: slideNum,
              divPrefix: spec.divisionPrefix,
              itemId: item.id,
            });
          const driveFileId = driveIdByName.get(fileName) || '';
          const localFile = path.join(localStageDir, fileName);
          if (!(await fileExists(localFile))) {
            await drive.downloadFile(`${spec.batchRelPath}/${fileName}`, localFile);
          }
          const previewDataUri = await imageToWebpDataUri(localFile, {
            width: 420,
            quality: 72,
          });
          manifestSlides.push({
            slideIndex: slideNum,
            fileName,
            driveFileId,
            localRelPath: `${spec.category}/${spec.folderCode}/${fileName}`,
            previewDataUri,
          });
        }

        manifestItems.push({
          id: item.id,
          code: postCode,
          kind: 'carousel',
          category: spec.category,
          brand: order.brand,
          division: order.division || '',
          divisionPrefix: spec.divisionPrefix,
          batchCode: spec.batchCode,
          folderCode: spec.folderCode,
          driveFolderId,
          title: prev.title || cleanHeadlineTitle(slides[0]?.headline || item.id),
          theme,
          platforms,
          suggestedSlot,
          caption,
          slides: manifestSlides,
        });
      } else {
        const fileName =
          stageEntry?.fileName ||
          formatVisualFileName({
            postCode,
            slideIndex: null,
            divPrefix: spec.divisionPrefix,
            itemId: item.id,
          });
        const driveFileId = driveIdByName.get(fileName) || '';
        const localFile = path.join(localStageDir, fileName);
        if (!(await fileExists(localFile))) {
          await drive.downloadFile(`${spec.batchRelPath}/${fileName}`, localFile);
        }
        const previewDataUri = await imageToWebpDataUri(localFile, {
          width: 460,
          quality: 74,
        });

        manifestItems.push({
          id: item.id,
          code: postCode,
          kind: 'single',
          category: spec.category,
          brand: order.brand,
          division: order.division || '',
          divisionPrefix: spec.divisionPrefix,
          batchCode: spec.batchCode,
          folderCode: spec.folderCode,
          driveFolderId,
          title: prev.title || cleanHeadlineTitle(item.headline || item.title || item.id),
          theme,
          platforms,
          suggestedSlot,
          caption,
          fileName,
          driveFileId,
          localRelPath: `${spec.category}/${spec.folderCode}/${fileName}`,
          previewDataUri,
        });
      }
    }
  } else if (engine === 'motion') {
    const reelEntries =
      Array.isArray(order.reels) && order.reels.length > 0
        ? order.reels.map((reel) => ({
            id: reel.id,
            code: String(reel.code || '').trim().toUpperCase(),
            slug: reel.slug,
            maxSlugLen: 20,
            title: reel.title,
            theme: reel.theme,
            themeVariant: reel.themeVariant ?? order.themeVariant,
            platforms: reel.platforms ?? order.platforms,
            suggestedSlot: reel.suggestedSlot ?? order.suggestedSlot,
            caption: reel.caption ?? order.caption,
          }))
        : [
            {
              id: order.orderId,
              code: spec.batchCode,
              slug: spec.topicSlug,
              maxSlugLen: 12,
              title: order.title,
              theme: order.theme,
              themeVariant: order.themeVariant,
              platforms: order.platforms,
              suggestedSlot: order.suggestedSlot,
              caption: order.caption,
            },
          ];

    for (const rEntry of reelEntries) {
      const prev = prevById.get(rEntry.id) || {};
      const stageEntry = stageMap?.items?.find((s) => s.itemId === rEntry.id);
      const defaults = formatMotionFileNames({
        batchCode: rEntry.code,
        divPrefix: spec.divisionPrefix,
        topicSlug: rEntry.slug,
        maxSlugLen: rEntry.maxSlugLen,
      });
      const videoFileName = stageEntry?.videoFileName || defaults.videoFileName;
      const coverFileName = stageEntry?.coverFileName || defaults.coverFileName;

      const videoDriveFileId = driveIdByName.get(videoFileName) || '';
      const coverDriveFileId = driveIdByName.get(coverFileName) || '';

      const localVideo = path.join(localStageDir, videoFileName);
      if (!(await fileExists(localVideo))) {
        await drive.downloadFile(`${spec.batchRelPath}/${videoFileName}`, localVideo);
      }
      const localCover = path.join(localStageDir, coverFileName);
      if (!(await fileExists(localCover)) && coverDriveFileId) {
        await drive.downloadFile(`${spec.batchRelPath}/${coverFileName}`, localCover);
      }

      const durationSec = stageEntry?.durationSec || getVideoDurationSec(localVideo);
      const keyframes = await extractReelKeyframeDataUris(localVideo, durationSec);
      const coverPreviewDataUri = (await fileExists(localCover))
        ? await imageToWebpDataUri(localCover, { width: 380, quality: 74 })
        : keyframes[0]?.previewDataUri || '';

      const theme = rEntry.theme || prev.theme || resolveItemTheme(rEntry.themeVariant);
      const platforms =
        rEntry.platforms || prev.platforms || ['instagram', 'tiktok', 'facebook', 'linkedin'];
      const suggestedSlot = rEntry.suggestedSlot || prev.suggestedSlot || '';
      const caption = rEntry.caption || prev.caption || '';

      manifestItems.push({
        id: rEntry.id,
        code: rEntry.code,
        kind: 'motion-reel',
        category: spec.category,
        brand: order.brand,
        division: order.division || '',
        divisionPrefix: spec.divisionPrefix,
        batchCode: spec.batchCode,
        folderCode: spec.folderCode,
        driveFolderId,
        title: prev.title || cleanHeadlineTitle(rEntry.title || rEntry.id),
        theme,
        platforms,
        suggestedSlot,
        caption,
        durationSec: Number(durationSec.toFixed(2)),
        videoFileName,
        videoDriveFileId,
        videoLocalRelPath: `${spec.category}/${spec.folderCode}/${videoFileName}`,
        coverFileName,
        coverDriveFileId,
        coverLocalRelPath: `${spec.category}/${spec.folderCode}/${coverFileName}`,
        coverPreviewDataUri,
        keyframes,
      });
    }
  }

  const manifest = {
    schemaVersion: 1,
    orderId: order.orderId,
    engine,
    brand: order.brand,
    division: order.division || '',
    divisionPrefix: spec.divisionPrefix,
    locale: order.locale,
    deliveryMonth: spec.deliveryMonth,
    category: spec.category,
    batchCode: spec.batchCode,
    rangeCode: spec.rangeCode,
    topicSlug: spec.topicSlug,
    folderCode: spec.folderCode,
    driveFolderId,
    updatedAt: new Date().toISOString(),
    items: manifestItems,
  };

  const localManifestDir = path.join(workDir, 'manifests');
  await mkdir(localManifestDir, { recursive: true });
  const localManifestPath = path.join(localManifestDir, `${spec.folderCode}.json`);
  await writeFile(localManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  await drive.uploadFile(localManifestPath, manifestRelPath, 'application/json');
  console.log(
    `[hub:build] uploaded manifest ${manifestRelPath} (${manifestItems.length} item(s), folderId=${driveFolderId})`
  );

  return manifest;
}

function buildBrandCssVars(tokens) {
  const p = tokens.palette || {};
  const arHeading = tokens.typography?.scripts?.arabic?.heading || 'IBM Plex Sans Arabic';
  const latinHeading = tokens.typography?.scripts?.latin?.heading || 'Plus Jakarta Sans';
  const monoFont = tokens.typography?.scripts?.arabic?.mono || 'JetBrains Mono';
  return [
    `      --bg: ${p.background || '#0A1628'};`,
    `      --surface: ${p.surface || '#11223D'};`,
    `      --primary: ${p.primary || '#0F2442'};`,
    `      --secondary: ${p.secondary || '#162B4D'};`,
    `      --ink: ${p.ink || '#F8FAFC'};`,
    `      --muted: ${p.muted || '#94A3B8'};`,
    `      --accent: ${p.accent || '#C5A059'};`,
    `      --font-ar: "${arHeading}";`,
    `      --font-latin: "${latinHeading}";`,
    `      --font-mono: "${monoFont}";`,
  ].join('\n');
}

async function resolveHubBrandSvgAndContact(brandDir, tokens, manifests) {
  const distinctDivs = [...new Set(manifests.map((m) => m.division).filter(Boolean))];
  const locale = tokens.defaultLocale || 'ar';
  let logoRel = tokens.glossary?.[locale]?.logoOnDark || tokens.glossary?.[locale]?.logo;
  let brandTitleName = tokens.glossary?.[locale]?.officialName || tokens.displayName || tokens.brandId;
  let divisionKey = 'default';

  if (distinctDivs.length === 1 && tokens.divisions?.[distinctDivs[0]]) {
    const divObj = tokens.divisions[distinctDivs[0]];
    logoRel = divObj.glossary?.[locale]?.logoOnDark || divObj.glossary?.[locale]?.logo || logoRel;
    brandTitleName = divObj.glossary?.[locale]?.officialName || brandTitleName;
    divisionKey = distinctDivs[0];
  }

  let svgMarkup = '';
  if (logoRel) {
    const absLogo = path.join(brandDir, logoRel);
    if (await fileExists(absLogo)) {
      svgMarkup = (await readFile(absLogo, 'utf8')).replace(/<\?xml[^>]*\?>\s*/i, '').trim();
    }
  }

  const brandContacts = resolveBrandContacts(tokens.brandId);
  const contact = brandContacts[divisionKey] || brandContacts.default || {
    domain: `${tokens.brandId}.com`,
    whatsapp: '',
  };

  return { svgMarkup, brandTitleName, contact };
}

function sortCodeNatural(a, b) {
  const diffCat = mediaCategoryRank(a.category) - mediaCategoryRank(b.category);
  if (diffCat !== 0) return diffCat;
  return String(a.folderCode || a.code || '').localeCompare(
    String(b.folderCode || b.code || ''),
    undefined,
    { numeric: true }
  );
}

export async function compileMonthlyHub({
  drive,
  brand,
  deliveryMonth,
  workDir,
  newlyBuiltManifest = null,
}) {
  const monthRelPath = `02-DELIVERIES/${brand}/${deliveryMonth}`;
  const manifestsDir = path.join(workDir, 'manifests');
  await rm(manifestsDir, { recursive: true, force: true });
  await mkdir(manifestsDir, { recursive: true });

  // List manifests on Drive first to capture ModTime and ignore _superseded-tests / _archive / _* / .*
  const driveManifestEntries = (await drive.lsJson(`${monthRelPath}/manifests`)).filter(
    (e) => !e.isDir && e.name.endsWith('.json') && !isIgnoredDeliveryName(e.name)
  );
  if (driveManifestEntries.length === 0) {
    throw new Error(`No active manifest JSON files found at ${monthRelPath}/manifests`);
  }

  const manifestMetaByFile = new Map(driveManifestEntries.map((e) => [e.name, e]));

  const downloadedFiles = await drive.downloadDir(`${monthRelPath}/manifests`, manifestsDir);
  if (downloadedFiles.length === 0) {
    throw new Error(`No manifest JSON files found at ${monthRelPath}/manifests`);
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
  manifests.sort(sortCodeNatural);

  // Preserve user overrides from existing publishing-hub.html on Drive
  const existingHubPath = path.join(workDir, 'existing-publishing-hub.html');
  let driveOverrides = {};
  if (await drive.downloadFile(`${monthRelPath}/publishing-hub.html`, existingHubPath)) {
    const existingHtml = await readFile(existingHubPath, 'utf8');
    driveOverrides = extractSavedOverridesFromHtml(existingHtml);
  }

  // Pull live browser edits from Cloud Hub (non-fatal warning if unreachable)
  const cloudCfg = getCloudHubConfig();
  let rawSavedOverrides = driveOverrides;
  if (cloudCfg.enabled) {
    try {
      const cloudOverrides = await pullOverridesFromCloudHub(cloudCfg, {
        brand,
        deliveryMonth,
      });
      rawSavedOverrides = mergeOverridesByTimestamp(driveOverrides, cloudOverrides);
      console.log(
        `[hub:build] pulled ${Object.keys(cloudOverrides).length} live override(s) from Cloud Hub`
      );
    } catch (err) {
      console.warn(`[hub:build] warning: failed to pull Cloud Hub overrides (${err.message})`);
    }
  }

  const brandDir = path.join(REPO_ROOT, 'brands', brand);
  const tokens = await readJson(path.join(brandDir, 'tokens.json'));
  const { svgMarkup, brandTitleName, contact } = await resolveHubBrandSvgAndContact(
    brandDir,
    tokens,
    manifests
  );

  // Canonical Deduplication Pass: strictly 1 winning card per (division, mediaKind, P/R code)
  const { items, batches, supersededIdMap, stats } = deduplicateHubManifestItems({
    manifests,
    manifestMetaByFile,
  });

  const {
    remappedOverrides: savedOverrides,
    remappedCount,
    droppedCount,
  } = remapSavedOverrides(rawSavedOverrides, {
    winningItems: items,
    supersededIdMap,
  });

  if (stats.dedupedCount > 0 || remappedCount > 0 || droppedCount > 0) {
    console.log(
      `[hub:build] canonical dedupe: raw=${stats.totalRawItems}, removed=${stats.dedupedCount}, final=${stats.finalItemCount}, remappedOverrides=${remappedCount}, droppedOrphanOverrides=${droppedCount}`
    );
  }

  const monthLabel = formatArabicMonthLabel(deliveryMonth);
  const hubTitle = `مركز جدولة ونشر ${brandTitleName} — ${monthLabel}`;

  const hubData = {
    brand,
    brandDisplayName: tokens.displayName || brand,
    brandArabicName: brandTitleName,
    deliveryMonth,
    deliveryMonthLabel: monthLabel,
    generatedAt: new Date().toISOString(),
    timezone: 'Europe/Istanbul (UTC+3:00)',
    domain: contact.domain,
    whatsapp: contact.whatsapp,
    divisionColors: buildDivisionColorsMap(tokens),
    batches,
    items,
  };

  const templatePath = path.join(
    REPO_ROOT,
    'scripts',
    'templates',
    'publishing-hub.template.html'
  );
  let html = await readFile(templatePath, 'utf8');

  const escapeHtml = (raw) =>
    String(raw ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeJson = (obj) =>
    JSON.stringify(obj)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');

  const replacements = new Map([
    ['__PAGE_TITLE__', escapeHtml(hubTitle)],
    ['__GOOGLE_FONTS_HREF__', escapeHtml(buildGoogleFontsHref(tokens))],
    ['__BRAND_CSS_VARS__', buildBrandCssVars(tokens)],
    ['__BRAND_LOGO_SVG__', svgMarkup],
    ['__HUB_TITLE__', escapeHtml(hubTitle)],
    ['__BRAND_DOMAIN__', escapeHtml(contact.domain)],
    ['__BRAND_WHATSAPP__', escapeHtml(contact.whatsapp)],
    ['__HUB_DATA_JSON__', safeJson(hubData)],
    ['__HUB_SAVED_OVERRIDES_JSON__', safeJson(savedOverrides)],
  ]);

  for (const [token, value] of replacements) {
    html = html.split(token).join(value);
  }

  const outHubPath = path.join(workDir, 'publishing-hub.html');
  await writeFile(outHubPath, html, 'utf8');
  await drive.uploadFile(outHubPath, `${monthRelPath}/publishing-hub.html`, 'text/html');
  console.log(
    `[hub:build] compiled & uploaded ${monthRelPath}/publishing-hub.html (${items.length} items, ${Object.keys(savedOverrides).length} preserved override(s))`
  );

  // Sync canonical deduplicated catalog & prune superseded manifests on Cloud Hub (non-fatal)
  if (cloudCfg.enabled) {
    try {
      const syncRes = await syncCanonicalCatalogToCloudHub({
        cfg: cloudCfg,
        drive,
        brand,
        deliveryMonth,
        manifests,
        manifestMetaByFile,
        driveOverrides,
        logPrefix: '[hub:build]',
      });
      console.log(
        `[hub:build] synced canonical catalog ${brand}/${deliveryMonth} to Cloud Hub (apiVersion=${syncRes.apiVersion}, ${syncRes.manifestCount} manifest(s), ${syncRes.itemCount} item(s))`
      );
    } catch (err) {
      console.warn(`[hub:build] warning: failed to push to Cloud Hub (${err.message})`);
    }
  }

  return { outHubPath, hubData, savedOverrides };
}

async function main() {
  const { args } = parseCliArgs();
  const drive = createDriveClient({ preferRclone: true });

  if (args['compile-only']) {
    const brand = String(args.brand || '').trim();
    const deliveryMonth = String(args.month || '').trim();
    if (!brand || !/^\d{4}-(0[1-9]|1[0-2])$/.test(deliveryMonth)) {
      throw new Error('Usage with --compile-only: --brand=<slug> --month=<YYYY-MM>');
    }
    const workDir = path.join(REPO_ROOT, '.cache', 'hub-work', brand, deliveryMonth);
    await mkdir(workDir, { recursive: true });
    await compileMonthlyHub({ drive, brand, deliveryMonth, workDir });
    return;
  }

  const engine =
    typeof args.engine === 'string'
      ? args.engine
      : (await detectActiveEngines())[0];
  if (!engine || (engine !== 'visual' && engine !== 'motion')) {
    throw new Error('Specify --engine=visual or --engine=motion (or ensure an active order exists).');
  }

  const orderPath = path.join(REPO_ROOT, 'orders', 'active', engine, 'order.json');
  const order = await readJson(orderPath);
  const spec = resolveDeliverySpec(engine, order);
  const workDir = path.join(REPO_ROOT, '.cache', 'hub-work', order.brand, spec.deliveryMonth);
  await mkdir(workDir, { recursive: true });

  const newlyBuiltManifest = await buildOrderManifest({ drive, engine, order, workDir });
  if (args['manifest-only']) {
    return;
  }
  await compileMonthlyHub({
    drive,
    brand: order.brand,
    deliveryMonth: spec.deliveryMonth,
    workDir,
    newlyBuiltManifest,
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main().catch((err) => {
    console.error(`[hub:build] error: ${err.message}`);
    process.exit(1);
  });
}
