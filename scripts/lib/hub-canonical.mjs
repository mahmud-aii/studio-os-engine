import {
  buildBrandPayload,
  inspectMonthOnCloudHub,
  mergeOverridesByTimestamp,
  pingCloudHub,
  pruneManifestsOnCloudHub,
  pullOverridesFromCloudHub,
  pushBrandToCloudHub,
  pushManifestToCloudHub,
  seedOverridesToCloudHub,
} from './cloud-hub-client.mjs';
import {
  SUPERSEDED_DIR_NAME,
  extractCanonicalCode,
  isCleanPostBatchCode,
  isIgnoredDeliveryName,
  normalizeCanonicalBatchBadge,
  normalizeDivisionKey,
  resolveCanonicalItemKey,
} from './delivery-naming.mjs';

function parseTimestampMs(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const parsed = Date.parse(String(raw || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function computeDeliveryPriorityTier(item, manifest) {
  const category = String(item?.category || manifest?.category || '').toLowerCase();
  const haystack = [
    manifest?.orderId,
    item?.batchCode,
    manifest?.batchCode,
    item?.folderCode,
    manifest?.folderCode,
  ]
    .filter(Boolean)
    .join(' ');
  if (
    category === 'social-posts' &&
    /(?:audit[-_]?b\d+|(?:^|[\s_-])b0[1-9](?:$|[\s_-]))/i.test(haystack)
  ) {
    return 3;
  }
  if (/(?:refresh|vrf|fix|patch|polish|remed)/i.test(haystack)) {
    return 2;
  }
  if (isCleanPostBatchCode(item?.batchCode || manifest?.batchCode)) {
    return 1;
  }
  return 0;
}

function computeItemIntegrityScore(item) {
  let score = 0;
  if (item?.kind === 'carousel') {
    const slides = Array.isArray(item.slides) ? item.slides : [];
    if (slides.length > 0) score += 2;
    const withDriveId = slides.filter((s) => Boolean(s?.driveFileId)).length;
    const withPreview = slides.filter((s) => Boolean(s?.previewDataUri)).length;
    if (slides.length > 0 && withDriveId === slides.length) score += 3;
    if (slides.length > 0 && withPreview === slides.length) score += 2;
  } else if (item?.kind === 'motion-reel') {
    if (item.videoDriveFileId) score += 3;
    if (item.coverDriveFileId) score += 2;
    if (item.coverPreviewDataUri) score += 2;
  } else {
    if (item?.driveFileId) score += 3;
    if (item?.previewDataUri) score += 2;
  }
  if (String(item?.caption || '').trim().length >= 20) score += 1;
  if (String(item?.suggestedSlot || '').trim().length > 0) score += 1;
  return score;
}

export function mediaCategoryRank(category, mediaKind = '') {
  if (category === 'motion-reels' || mediaKind === 'reel') return 0;
  if (category === 'social-posts' || mediaKind === 'post') return 1;
  if (category === 'brand-identity' || mediaKind === 'brand-book') return 2;
  return 3;
}

export function deduplicateHubManifestItems({
  manifests = [],
  manifestMetaByFile = new Map(),
  defaultPostsPerBatch = 4,
} = {}) {
  const groups = new Map();
  let totalRawItems = 0;

  for (const manifest of manifests) {
    const fileKey = manifest?.__manifestFile || `${manifest?.folderCode || ''}.json`;
    const meta = manifestMetaByFile.get(fileKey) || null;
    const manifestModMs = Math.max(
      parseTimestampMs(manifest?.updatedAt),
      parseTimestampMs(meta?.modTime)
    );

    for (const rawItem of manifest?.items || []) {
      totalRawItems += 1;
      const item = {
        ...rawItem,
        brand: rawItem.brand || manifest.brand || '',
        division: rawItem.division || manifest.division || '',
        divisionPrefix: rawItem.divisionPrefix || manifest.divisionPrefix || '',
        category: rawItem.category || manifest.category || '',
        batchCode: rawItem.batchCode || manifest.batchCode || '',
        folderCode: rawItem.folderCode || manifest.folderCode || '',
      };

      const canonical = resolveCanonicalItemKey(item, manifest);
      const effectiveTimeMs = Math.max(
        parseTimestampMs(item.updatedAt),
        parseTimestampMs(item.modTime),
        manifestModMs
      );
      const entry = {
        item,
        manifest,
        canonical,
        effectiveTimeMs,
        integrityScore: computeItemIntegrityScore(item),
        priorityTier: computeDeliveryPriorityTier(item, manifest),
      };

      const bucket = groups.get(canonical.key) || [];
      bucket.push(entry);
      groups.set(canonical.key, bucket);
    }
  }

  const supersededIdMap = new Map();
  const supersededCount = { total: 0 };
  const winners = [];

  for (const candidates of groups.values()) {
    candidates.sort((a, b) => {
      if (b.effectiveTimeMs !== a.effectiveTimeMs) return b.effectiveTimeMs - a.effectiveTimeMs;
      if (b.integrityScore !== a.integrityScore) return b.integrityScore - a.integrityScore;
      if (b.priorityTier !== a.priorityTier) return b.priorityTier - a.priorityTier;
      return String(b.item.folderCode || '').localeCompare(String(a.item.folderCode || ''), undefined, {
        numeric: true,
      });
    });

    const winner = candidates[0];
    const losers = candidates.slice(1);
    supersededCount.total += losers.length;

    const mergedItem = { ...winner.item };
    const winnerCap = String(mergedItem.caption || '').trim();
    if (winnerCap.length < 20) {
      let bestCap = winnerCap;
      for (const l of losers) {
        const lCap = String(l.item.caption || '').trim();
        if (lCap.length > bestCap.length) {
          bestCap = lCap;
        }
      }
      if (bestCap.length > winnerCap.length) {
        mergedItem.caption = bestCap;
      }
    }

    if (!String(mergedItem.suggestedSlot || '').trim()) {
      const slotDonor = losers.find((l) => String(l.item.suggestedSlot || '').trim().length > 0);
      if (slotDonor) mergedItem.suggestedSlot = slotDonor.item.suggestedSlot;
    }

    if (!String(mergedItem.title || '').trim() || mergedItem.title === mergedItem.id) {
      const titleDonor = losers.find(
        (l) => String(l.item.title || '').trim().length > 0 && l.item.title !== l.item.id
      );
      if (titleDonor) mergedItem.title = titleDonor.item.title;
    }

    if (!Array.isArray(mergedItem.platforms) || mergedItem.platforms.length === 0) {
      const platDonor = losers.find(
        (l) => Array.isArray(l.item.platforms) && l.item.platforms.length > 0
      );
      if (platDonor) mergedItem.platforms = platDonor.item.platforms;
    }

    for (const l of losers) {
      if (l.item.id && mergedItem.id && l.item.id !== mergedItem.id) {
        supersededIdMap.set(l.item.id, mergedItem.id);
      }
    }

    winners.push({
      ...winner,
      item: mergedItem,
    });
  }

  // Build clean V-batch lookup per division from any already-clean Vxx social-post batches
  const cleanLookupByDiv = new Map();
  const cleanBatchSizeHints = new Map();
  for (const w of winners) {
    if (w.canonical.mediaKind !== 'post') continue;
    const rawBatch = String(w.item.batchCode || '').trim().toUpperCase();
    if (!isCleanPostBatchCode(rawBatch)) continue;
    const divKey = w.canonical.divisionKey;
    if (!cleanLookupByDiv.has(divKey)) cleanLookupByDiv.set(divKey, new Map());
    cleanLookupByDiv.get(divKey).set(w.canonical.number, {
      batchCode: rawBatch,
      folderCode: w.item.folderCode,
    });
    const batchCounts = cleanBatchSizeHints.get(divKey) || new Map();
    batchCounts.set(rawBatch, (batchCounts.get(rawBatch) || 0) + 1);
    cleanBatchSizeHints.set(divKey, batchCounts);
  }

  // Normalize canonical code and clean batch badge on every winner
  const normalizedWinners = winners.map((w) => {
    const divKey = w.canonical.divisionKey;
    const countsMap = cleanBatchSizeHints.get(divKey);
    let postsPerBatch = defaultPostsPerBatch;
    if (countsMap && countsMap.size > 0) {
      const maxCleanSize = Math.max(...countsMap.values());
      if (maxCleanSize >= 2 && maxCleanSize <= 10) postsPerBatch = maxCleanSize;
    }

    const badge = normalizeCanonicalBatchBadge({
      mediaKind: w.canonical.mediaKind,
      canonicalCode: w.canonical.canonicalCode,
      canonicalNumber: w.canonical.number,
      rawBatchCode: w.item.batchCode,
      rawFolderCode: w.item.folderCode,
      divisionPrefix: w.item.divisionPrefix || '',
      cleanBatchLookup: cleanLookupByDiv.get(divKey) || null,
      defaultPostsPerBatch: postsPerBatch,
    });

    const itemOut = {
      ...w.item,
      code:
        w.canonical.mediaKind === 'post' || w.canonical.mediaKind === 'reel'
          ? w.canonical.canonicalCode
          : w.item.code,
      batchCode: badge.batchCode,
      folderCode: badge.folderCode,
    };
    if (badge.normalized && w.item.folderCode && w.item.folderCode !== badge.folderCode) {
      itemOut.sourceFolderCode = w.item.folderCode;
    }
    return {
      ...w,
      item: itemOut,
    };
  });

  // Sort cleanly: R01..R10 (motion-reels), then P01..P40 (social-posts), then brand-identity
  normalizedWinners.sort((a, b) => {
    const diffCat =
      mediaCategoryRank(a.item.category, a.canonical.mediaKind) -
      mediaCategoryRank(b.item.category, b.canonical.mediaKind);
    if (diffCat !== 0) return diffCat;

    const divCmp = String(a.canonical.divisionKey || '').localeCompare(
      String(b.canonical.divisionKey || '')
    );
    if (divCmp !== 0) return divCmp;

    if (a.canonical.number !== b.canonical.number) {
      return a.canonical.number - b.canonical.number;
    }

    const codeCmp = String(a.item.code || '').localeCompare(String(b.item.code || ''), undefined, {
      numeric: true,
    });
    if (codeCmp !== 0) return codeCmp;
    return String(a.item.id || '').localeCompare(String(b.item.id || ''));
  });

  const items = normalizedWinners.map((w) => w.item);
  const batchesMap = new Map();
  for (const it of items) {
    const key = `${it.category || ''}::${it.folderCode || ''}`;
    if (!batchesMap.has(key)) {
      batchesMap.set(key, {
        folderCode: it.folderCode,
        batchCode: it.batchCode,
        divisionPrefix: it.divisionPrefix || '',
        category: it.category,
        count: 0,
      });
    }
    batchesMap.get(key).count += 1;
  }

  return {
    items,
    batches: Array.from(batchesMap.values()),
    supersededIdMap,
    stats: {
      totalRawItems,
      dedupedCount: supersededCount.total,
      finalItemCount: items.length,
    },
  };
}

export function remapSavedOverrides(
  savedOverrides = {},
  { winningItems = [], supersededIdMap = new Map() } = {}
) {
  if (!savedOverrides || typeof savedOverrides !== 'object') {
    return { remappedOverrides: {}, remappedCount: 0, droppedCount: 0 };
  }

  const winnerById = new Map();
  const winnersByCode = new Map();
  const winnersByDivCode = new Map();

  for (const it of winningItems) {
    if (!it?.id) continue;
    winnerById.set(it.id, it);
    const canonical = resolveCanonicalItemKey(it);
    if (canonical.mediaKind === 'post' || canonical.mediaKind === 'reel') {
      const codeKey = `${canonical.mediaKind}::${canonical.canonicalCode}`;
      const arr = winnersByCode.get(codeKey) || [];
      arr.push(it);
      winnersByCode.set(codeKey, arr);

      const divKey = `${canonical.divisionKey}::${codeKey}`;
      const dArr = winnersByDivCode.get(divKey) || [];
      dArr.push(it);
      winnersByDivCode.set(divKey, dArr);
    }
  }

  let remappedOverrides = {};
  let remappedCount = 0;
  let droppedCount = 0;

  for (const [origKey, val] of Object.entries(savedOverrides)) {
    if (!val || typeof val !== 'object') continue;
    let targetId = null;

    if (winnerById.has(origKey)) {
      targetId = origKey;
    } else if (supersededIdMap.has(origKey) && winnerById.has(supersededIdMap.get(origKey))) {
      targetId = supersededIdMap.get(origKey);
      remappedCount += 1;
    } else {
      const parsed = extractCanonicalCode(origKey);
      if (parsed) {
        const divKey = normalizeDivisionKey({ hint: origKey });
        const codeKey = `${parsed.mediaKind}::${parsed.canonicalCode}`;
        const divMatches =
          divKey !== 'DEFAULT' ? winnersByDivCode.get(`${divKey}::${codeKey}`) || [] : [];
        if (divMatches.length === 1) {
          targetId = divMatches[0].id;
          remappedCount += 1;
        } else {
          const allMatches = winnersByCode.get(codeKey) || [];
          if (allMatches.length === 1) {
            targetId = allMatches[0].id;
            remappedCount += 1;
          }
        }
      }
    }

    if (!targetId) {
      droppedCount += 1;
      continue;
    }

    remappedOverrides = mergeOverridesByTimestamp(remappedOverrides, { [targetId]: val });
  }

  return { remappedOverrides, remappedCount, droppedCount };
}

export function buildCanonicalCloudManifests({
  brand,
  deliveryMonth,
  items = [],
  batches = [],
  sourceManifests = [],
  legacyFolderCodes = [],
  useLegacyFolderAliases = false,
}) {
  const sourceByFolder = new Map();
  for (const m of sourceManifests) {
    if (m?.folderCode) sourceByFolder.set(m.folderCode, m);
  }

  const nowIso = new Date().toISOString();
  const usedLegacy = new Set();
  const canonicalManifests = [];

  for (const batch of batches) {
    const batchItems = items.filter(
      (it) => it.category === batch.category && it.folderCode === batch.folderCode
    );
    if (batchItems.length === 0) continue;

    let targetFolderCode = batch.folderCode;
    if (useLegacyFolderAliases && batch.category === 'social-posts') {
      const prefix = `${batch.folderCode}_`;
      const legacyMatch = legacyFolderCodes.find(
        (fc) => !usedLegacy.has(fc) && (fc === batch.folderCode || fc.startsWith(prefix))
      );
      if (legacyMatch) {
        targetFolderCode = legacyMatch;
        usedLegacy.add(legacyMatch);
      }
    }

    const firstItem = batchItems[0];
    const srcMeta =
      sourceByFolder.get(firstItem.sourceFolderCode || '') ||
      sourceByFolder.get(batch.folderCode) ||
      sourceManifests.find((m) => m.category === batch.category) ||
      {};

    const mappedItems = batchItems.map((it) => ({
      ...it,
      batchCode: batch.batchCode,
      folderCode: targetFolderCode,
    }));

    canonicalManifests.push({
      schemaVersion: 1,
      orderId: srcMeta.orderId || `${brand}-${deliveryMonth}-${targetFolderCode}`,
      engine: batch.category === 'motion-reels' ? 'motion' : 'visual',
      brand,
      division: firstItem.division || srcMeta.division || '',
      divisionPrefix: batch.divisionPrefix || firstItem.divisionPrefix || '',
      locale: srcMeta.locale || 'ar',
      deliveryMonth,
      category: batch.category,
      batchCode: batch.batchCode,
      folderCode: targetFolderCode,
      driveFolderId: firstItem.driveFolderId || srcMeta.driveFolderId || '',
      updatedAt: nowIso,
      items: mappedItems,
    });
  }

  return {
    canonicalManifests,
    keepFolderCodes: canonicalManifests.map((m) => m.folderCode),
  };
}

export async function syncCanonicalCatalogToCloudHub({
  cfg,
  drive = null,
  brand,
  deliveryMonth,
  manifests = [],
  manifestMetaByFile = new Map(),
  driveOverrides = {},
  logPrefix = '[hub:sync]',
}) {
  const syncStartedAt = new Date().toISOString();
  const ping = await pingCloudHub(cfg);
  const supportsV2 =
    Number(ping?.apiVersion || 1) >= 2 ||
    (Array.isArray(ping?.capabilities) && ping.capabilities.includes('prune_manifests'));

  const deduped = deduplicateHubManifestItems({ manifests, manifestMetaByFile });
  const { items, batches, supersededIdMap, stats } = deduped;

  // Discover any previously quarantined manifest folderCodes on Drive for v1 fallback cleanup
  const supersededFolderCodes = [];
  if (drive) {
    try {
      const supEntries = await drive.lsJson(
        `02-DELIVERIES/${brand}/${deliveryMonth}/${SUPERSEDED_DIR_NAME}/manifests`
      );
      for (const e of supEntries) {
        if (!e.isDir && e.name.endsWith('.json') && !isIgnoredDeliveryName(e.name)) {
          supersededFolderCodes.push(e.name.slice(0, -5));
        }
      }
    } catch {
      // Non-fatal if _superseded-tests/manifests does not exist
    }
  }

  const { canonicalManifests, keepFolderCodes } = buildCanonicalCloudManifests({
    brand,
    deliveryMonth,
    items,
    batches,
    sourceManifests: manifests,
    legacyFolderCodes: supersededFolderCodes,
    useLegacyFolderAliases: !supportsV2,
  });

  // Pull live server overrides first so browser edits ("محفوظ سحابياً") are preserved & remapped
  let cloudOverrides = {};
  try {
    cloudOverrides = await pullOverridesFromCloudHub(cfg, { brand, deliveryMonth });
  } catch (err) {
    console.warn(`${logPrefix} warning: could not pull existing Cloud Hub overrides (${err.message})`);
  }

  const mergedRawOverrides = mergeOverridesByTimestamp(driveOverrides, cloudOverrides);
  const { remappedOverrides, remappedCount, droppedCount } = remapSavedOverrides(
    mergedRawOverrides,
    { winningItems: items, supersededIdMap }
  );

  // 1. Push brand profile
  const brandPayload = await buildBrandPayload(brand);
  await pushBrandToCloudHub(cfg, brandPayload);

  // 2. Push canonical deduplicated manifests
  let totalItems = 0;
  for (const cm of canonicalManifests) {
    const res = await pushManifestToCloudHub(cfg, cm);
    totalItems += res.itemCount;
    console.log(
      `${logPrefix} pushed ${brand}/${deliveryMonth}/${cm.folderCode} [${cm.batchCode}] (${res.itemCount} item(s), ${res.chunksSent} chunk(s), max ${Math.round(res.maxChunkBytes / 1024)}KB)`
    );
  }

  // 3. Prune obsolete/superseded manifests on the server
  const keepSet = new Set(keepFolderCodes);
  let prunedFolderCodes = [];
  let emptiedLegacyCodes = [];

  if (supportsV2) {
    const pruneRes = await pruneManifestsOnCloudHub(cfg, {
      brand,
      deliveryMonth,
      keepFolderCodes,
    });
    prunedFolderCodes = pruneRes.prunedFolderCodes || [];
    console.log(
      `${logPrefix} pruned ${prunedFolderCodes.length} superseded manifest(s) on server (kept ${pruneRes.keptCount}): [${prunedFolderCodes.join(', ')}]`
    );
  } else {
    const allKnownCodes = new Set([
      ...manifests.map((m) => m?.folderCode).filter(Boolean),
      ...supersededFolderCodes,
    ]);
    for (const staleCode of [...allKnownCodes].sort()) {
      if (keepSet.has(staleCode)) continue;
      await pushManifestToCloudHub(cfg, {
        schemaVersion: 1,
        brand,
        deliveryMonth,
        division: '',
        divisionPrefix: '',
        category: 'z-pruned',
        batchCode: '',
        folderCode: staleCode,
        updatedAt: syncStartedAt,
        items: [],
      });
      emptiedLegacyCodes.push(staleCode);
      console.log(
        `${logPrefix} [v1-fallback] emptied superseded manifest ${brand}/${deliveryMonth}/${staleCode} (0 items)`
      );
    }
    if (emptiedLegacyCodes.length > 0) {
      console.warn(
        `${logPrefix} notice: Cloud Hub server is running api.php v1 (no prune_manifests unlink). Emptied ${emptiedLegacyCodes.length} stale manifest(s) so 0 duplicate items are served; upload rebuilt cloud-hub-deploy.zip to unlink them permanently.`
      );
    }
  }

  // 4. Write back remapped & timestamp-merged overrides
  let seededRes = null;
  if (supportsV2 || Object.keys(remappedOverrides).length > 0) {
    seededRes = await seedOverridesToCloudHub(cfg, {
      brand,
      deliveryMonth,
      overrides: remappedOverrides,
      mode: supportsV2 ? 'replace' : 'merge',
      syncStartedAt,
    });
    console.log(
      `${logPrefix} synced overrides for ${brand}/${deliveryMonth} (mode=${supportsV2 ? 'replace' : 'merge'}): seeded=${seededRes.seededCount}, skippedNewer=${seededRes.skippedNewerCount}, remapped=${remappedCount}, droppedOrphans=${droppedCount}, total=${seededRes.totalOverrides}`
    );
  }

  // 5. Inspect live server state when api.php v2 is deployed
  let inspection = null;
  if (supportsV2) {
    inspection = await inspectMonthOnCloudHub(cfg, { brand, deliveryMonth });
    if (inspection?.supported) {
      console.log(
        `${logPrefix} live verify ${brand}/${deliveryMonth}: totalItems=${inspection.totalItems} (reels=${inspection.reelCount}, posts=${inspection.postCount}), manifests=${inspection.manifestFiles?.length || 0}, batches=${inspection.batches?.length || 0}`
      );
    }
  }

  return {
    brand,
    deliveryMonth,
    apiVersion: supportsV2 ? 2 : 1,
    manifestCount: canonicalManifests.length,
    itemCount: totalItems,
    stats,
    batches,
    keepFolderCodes,
    prunedFolderCodes,
    emptiedLegacyCodes,
    seededRes,
    inspection,
  };
}
