import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ensureTactileFoley } from './ensure-tactile-foley.mjs';
import {
  SUPERSEDED_DIR_NAME,
  extractCanonicalCode,
  extractCanonicalCodesFromName,
  formatMotionFileNames,
  formatVisualFileName,
  isIgnoredDeliveryName,
  normalizeDivisionKey,
  resolveCanonicalItemKey,
  resolveDeliverySpec,
  resolveItemPostCode,
} from './lib/delivery-naming.mjs';
import { createDriveClient } from './lib/drive-client.mjs';
import { extractReelCoverPng, getVideoDurationSec } from './lib/media-preview.mjs';
import {
  REPO_ROOT,
  detectActiveEngines,
  extractOrderMediaPaths,
  fileExists,
  parseCliArgs,
  readJson,
} from './order-check.mjs';

const SUBFOLDERS = ['audio', 'images', 'videos'];
const EXT_GROUPS = {
  audio: ['.wav', '.mp3', '.m4a', '.aac', '.ogg'],
  images: ['.png', '.jpg', '.jpeg', '.webp'],
  videos: ['.mp4', '.mov', '.webm'],
};

const PULL_MANIFEST_PATH = path.join(REPO_ROOT, '.cache', 'media', '.pull-manifest.json');

function listConfiguredRemotes() {
  const binCheck = spawnSync('which', ['rclone'], { encoding: 'utf8' });
  if (binCheck.status !== 0) {
    return { installed: false, initialized: false, remotes: [] };
  }
  const listRes = spawnSync('rclone', ['listremotes'], { encoding: 'utf8' });
  if (listRes.status !== 0) {
    return { installed: true, initialized: false, remotes: [] };
  }
  const remotes = listRes.stdout
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/:$/, ''))
    .filter(Boolean);
  return { installed: true, initialized: true, remotes };
}

function getRemoteName() {
  const explicit = process.env.RCLONE_REMOTE?.trim().replace(/:$/, '');
  if (explicit) return explicit;

  const { remotes } = listConfiguredRemotes();
  if (remotes.includes('gdrive')) return 'gdrive';
  if (remotes.length > 0) return remotes[0];
  return 'gdrive';
}

function isRcloneConfigured(remote) {
  const { installed, initialized, remotes } = listConfiguredRemotes();
  if (!installed) {
    return { ready: false, reason: 'rclone CLI not installed in current environment' };
  }
  if (!initialized) {
    return { ready: false, reason: 'rclone config not initialized' };
  }
  if (!remotes.includes(remote)) {
    return {
      ready: false,
      reason: `rclone remote "${remote}:" not found (configured remotes: ${remotes.join(', ') || 'none'})`,
    };
  }
  return { ready: true, reason: '' };
}

function isGdriveCliReady() {
  const binCheck = spawnSync('which', ['gdrive'], { encoding: 'utf8' });
  if (binCheck.status !== 0) return false;
  const authRes = spawnSync('gdrive', ['auth', 'status'], { encoding: 'utf8' });
  const combined = `${authRes.stdout || ''}\n${authRes.stderr || ''}`;
  return authRes.status === 0 && /Logged in/i.test(combined);
}

function resolveCategory(engine, order) {
  if (engine === 'motion') return 'motion-reels';
  if (order.mode === 'brand-book') return 'brand-identity';
  return 'social-posts';
}

function getDriveRoot(remote) {
  const override = process.env.STUDIO_DRIVE_ROOT?.trim().replace(/\/$/, '');
  if (override) return override;
  return `${remote}:Studio-OS-Drive`;
}

function runRclone(args) {
  execFileSync('rclone', args, { stdio: 'inherit' });
}

function parseMediaRef(rawRef) {
  const normalized = String(rawRef).trim().replace(/\\/g, '/').replace(/^\.\//, '');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const folder = parts[0].toLowerCase();
  const relInsideFolder = parts.slice(1).join('/');
  const fileName = parts[parts.length - 1];
  const ext = path.extname(fileName).toLowerCase();
  const baseName = ext ? fileName.slice(0, -ext.length) : fileName;
  return {
    raw: normalized,
    folder,
    relInsideFolder,
    fileName,
    baseName,
    ext,
    isGenerated: folder === 'sfx',
  };
}

function findMatchingCandidate(ref, candidateNames) {
  const allowedExts = EXT_GROUPS[ref.folder] ?? [];
  const targetNameLower = ref.fileName.toLowerCase();
  const targetBaseLower = ref.baseName.toLowerCase();

  // 1. Exact filename match first (if extension was provided)
  if (ref.ext) {
    const exact = candidateNames.find(
      (name) => path.posix.basename(name).toLowerCase() === targetNameLower
    );
    if (exact) return exact;
  }

  // 2. Flexible baseName + compatible extension match (in priority order)
  const byExt = new Map();
  for (const name of candidateNames) {
    const bn = path.posix.basename(name);
    const ext = path.posix.extname(bn).toLowerCase();
    const stem = ext ? bn.slice(0, -ext.length) : bn;
    if (stem.toLowerCase() === targetBaseLower && allowedExts.includes(ext)) {
      if (!byExt.has(ext)) byExt.set(ext, name);
    }
  }
  for (const ext of allowedExts) {
    if (byExt.has(ext)) return byExt.get(ext);
  }
  return null;
}

async function readPullManifest() {
  if (!(await fileExists(PULL_MANIFEST_PATH))) {
    return { orders: {} };
  }
  try {
    const raw = await readFile(PULL_MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : { orders: {} };
  } catch {
    return { orders: {} };
  }
}

async function writePullManifest(manifest) {
  await mkdir(path.dirname(PULL_MANIFEST_PATH), { recursive: true });
  await writeFile(PULL_MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

async function collectTargetPullRequests(args) {
  if (typeof args.files === 'string' && args.files.trim()) {
    const refs = args.files
      .split(',')
      .map((s) => parseMediaRef(s))
      .filter((r) => r && !r.isGenerated);
    return [{ engine: args.engine || 'manual', orderId: 'manual', refs }];
  }

  const engines =
    typeof args.engine === 'string' ? [args.engine] : await detectActiveEngines();

  const buckets = [];
  for (const engine of engines) {
    const orderPath = path.join(REPO_ROOT, 'orders', 'active', engine, 'order.json');
    if (!(await fileExists(orderPath))) continue;
    const order = await readJson(orderPath);
    const mediaPaths = extractOrderMediaPaths(engine, order);
    const refs = mediaPaths.map(parseMediaRef).filter((r) => r && !r.isGenerated);
    buckets.push({ engine, orderId: order.orderId, refs });
  }
  return buckets;
}

/* ============================================================================
 * RCLONE SELECTIVE PULL (01-INBOX -> 03-ARCHIVE flat & legacy fallback)
 * ============================================================================ */
function rcloneListFiles(remotePath, recursive = false) {
  const cmdArgs = ['lsf', remotePath, '--files-only', '--tpslimit', '4', '--retries', '5'];
  if (recursive) cmdArgs.push('-R');
  const res = spawnSync('rclone', cmdArgs, { encoding: 'utf8' });
  if (res.status !== 0) {
    if (res.status === 3 || /directory not found|not found/i.test(res.stderr || '')) {
      return [];
    }
    throw new Error(`rclone lsf failed (exit ${res.status})`);
  }
  return (res.stdout || '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\\/g, '/'))
    .filter(Boolean);
}

function rcloneCopyTo(src, dest) {
  const res = spawnSync('rclone', ['copyto', src, dest, '--tpslimit', '4', '--retries', '5'], {
    encoding: 'utf8',
  });
  if (res.status !== 0) {
    throw new Error(`rclone copyto failed (exit ${res.status})`);
  }
}

async function pullSelectiveViaRclone(remote, buckets, mediaRoot) {
  const driveRoot = getDriveRoot(remote);
  const inboxCache = new Map();
  let queueReadyCache = null;
  const archiveDirectCache = new Map();
  let archiveRecursiveCache = null;

  const getInboxFolder = (folder) => {
    if (!inboxCache.has(folder)) {
      inboxCache.set(folder, rcloneListFiles(`${driveRoot}/01-INBOX/${folder}`, false));
    }
    return inboxCache.get(folder);
  };

  const getQueueReadyRecursive = () => {
    if (queueReadyCache === null) {
      queueReadyCache = rcloneListFiles(`${driveRoot}/01-INBOX/queue/ready`, true).sort((a, b) =>
        b.localeCompare(a)
      );
    }
    return queueReadyCache;
  };

  const getArchiveDirectFolder = (folder) => {
    if (!archiveDirectCache.has(folder)) {
      archiveDirectCache.set(folder, rcloneListFiles(`${driveRoot}/03-ARCHIVE/${folder}`, false));
    }
    return archiveDirectCache.get(folder);
  };

  const getArchiveRecursive = () => {
    if (archiveRecursiveCache === null) {
      archiveRecursiveCache = rcloneListFiles(`${driveRoot}/03-ARCHIVE`, true).sort((a, b) =>
        b.localeCompare(a)
      );
    }
    return archiveRecursiveCache;
  };

  const manifest = await readPullManifest();

  for (const bucket of buckets) {
    const orderRecord = {
      engine: bucket.engine,
      updatedAt: new Date().toISOString(),
      fromInbox: [],
      fromArchive: [],
    };

    for (const ref of bucket.refs) {
      const inboxFiles = getInboxFolder(ref.folder);
      const inboxMatch = findMatchingCandidate(ref, inboxFiles);

      let remoteSrc = null;
      let matchedFileName = null;
      let sourceKind = null;

      if (inboxMatch) {
        matchedFileName = path.posix.basename(inboxMatch);
        remoteSrc = `${driveRoot}/01-INBOX/${ref.folder}/${matchedFileName}`;
        sourceKind = '01-INBOX';
      } else {
        // Fallback 0: Prepared Autopilot queue bundles 01-INBOX/queue/ready/<batch>/
        const queueReadyMatch = findMatchingCandidate(ref, getQueueReadyRecursive());
        if (queueReadyMatch) {
          matchedFileName = path.posix.basename(queueReadyMatch);
          remoteSrc = `${driveRoot}/01-INBOX/queue/ready/${queueReadyMatch}`;
          sourceKind = '01-INBOX/queue';
        } else {
          // Fallback 1: Direct reusable library 03-ARCHIVE/{audio,images,videos}/
          const archiveDirect = getArchiveDirectFolder(ref.folder);
          const directMatch = findMatchingCandidate(ref, archiveDirect);
          if (directMatch) {
            matchedFileName = path.posix.basename(directMatch);
            remoteSrc = `${driveRoot}/03-ARCHIVE/${ref.folder}/${matchedFileName}`;
            sourceKind = '03-ARCHIVE';
          } else {
            // Fallback 2: Legacy dated order folders inside 03-ARCHIVE/<dated>/{folder}/
            const allArchived = getArchiveRecursive().filter((entry) =>
              entry.includes(`/${ref.folder}/`)
            );
            const legacyMatch = findMatchingCandidate(ref, allArchived);
            if (legacyMatch) {
              matchedFileName = path.posix.basename(legacyMatch);
              remoteSrc = `${driveRoot}/03-ARCHIVE/${legacyMatch}`;
              sourceKind = '03-ARCHIVE';
            }
          }
        }
      }

      if (!remoteSrc || !matchedFileName) {
        console.warn(
          `[media:pull] WARNING: "${ref.raw}" not found in 01-INBOX/${ref.folder}/, 01-INBOX/queue/ready/, or 03-ARCHIVE/`
        );
        continue;
      }

      const matchedDest = path.join(mediaRoot, ref.folder, matchedFileName);
      console.log(`[media:pull] (${sourceKind}) ${remoteSrc} -> ${matchedDest}`);
      rcloneCopyTo(remoteSrc, matchedDest);

      if (ref.ext && matchedFileName.toLowerCase() !== ref.fileName.toLowerCase()) {
        const requestedDest = path.join(mediaRoot, ref.folder, ref.fileName);
        console.log(
          `[media:pull] resolved extension mismatch (${ref.fileName} -> ${matchedFileName}); mirroring to ${requestedDest}`
        );
        await copyFile(matchedDest, requestedDest);
      }

      const relMatched = `${ref.folder}/${matchedFileName}`;
      if (sourceKind === '01-INBOX') {
        if (!orderRecord.fromInbox.includes(relMatched)) orderRecord.fromInbox.push(relMatched);
      } else {
        if (!orderRecord.fromArchive.includes(relMatched)) orderRecord.fromArchive.push(relMatched);
      }
    }

    manifest.orders[bucket.orderId] = orderRecord;
  }

  await writePullManifest(manifest);
}

/* ============================================================================
 * GDRIVE CLI SELECTIVE PULL (Local fallback when rclone is not installed)
 * ============================================================================ */
async function gdriveJson(args) {
  for (let attempt = 1; attempt <= 8; attempt++) {
    const res = spawnSync('gdrive', [...args, '--json'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    if (res.status === 0) {
      return JSON.parse(res.stdout || '[]');
    }
    const err = `${res.stderr || ''}\n${res.stdout || ''}`;
    if (/rateLimitExceeded|RATE_LIMIT_EXCEEDED|Quota exceeded/i.test(err) && attempt < 8) {
      await new Promise((r) => setTimeout(r, 8000));
      continue;
    }
    throw new Error(`gdrive ${args.join(' ')} failed: ${err}`);
  }
  return [];
}

async function gdriveListChildren(folderId) {
  const items = await gdriveJson(['readonly', 'ls', folderId, '--max', '250']);
  return Array.isArray(items) ? items : [];
}

async function gdriveDownload(fileId, destPath) {
  for (let attempt = 1; attempt <= 8; attempt++) {
    const res = spawnSync('gdrive', ['readonly', 'download', fileId, '--out', destPath], {
      encoding: 'utf8',
    });
    if (res.status === 0) return;
    const err = `${res.stderr || ''}\n${res.stdout || ''}`;
    if (/rateLimitExceeded|RATE_LIMIT_EXCEEDED|Quota exceeded/i.test(err) && attempt < 8) {
      await new Promise((r) => setTimeout(r, 8000));
      continue;
    }
    throw new Error(`gdrive download ${fileId} failed: ${err}`);
  }
}

async function pullSelectiveViaGdrive(buckets, mediaRoot) {
  const roots = await gdriveJson([
    'readonly',
    'search',
    '--name-exact',
    'Studio-OS-Drive',
    '--type',
    'folder',
    '--max',
    '5',
  ]);
  const driveFolder = roots.find(
    (item) => item.mimeType === 'application/vnd.google-apps.folder'
  );
  if (!driveFolder) {
    throw new Error('Could not locate "Studio-OS-Drive" folder via gdrive CLI');
  }

  const topChildren = await gdriveListChildren(driveFolder.id);
  const inboxDir = topChildren.find((c) => c.name === '01-INBOX');
  const archiveDir = topChildren.find((c) => c.name === '03-ARCHIVE');

  const inboxSubChildren = inboxDir ? await gdriveListChildren(inboxDir.id) : [];
  const archiveSubChildren = archiveDir ? await gdriveListChildren(archiveDir.id) : [];

  const inboxFileMap = new Map();
  let queueReadyEntries = null;
  const archiveDirectFileMap = new Map();
  let legacyArchiveFiles = null;

  const getInboxFiles = async (folder) => {
    if (!inboxFileMap.has(folder)) {
      const sub = inboxSubChildren.find((c) => c.name === folder);
      inboxFileMap.set(folder, sub ? await gdriveListChildren(sub.id) : []);
    }
    return inboxFileMap.get(folder);
  };

  const getQueueReadyFiles = async () => {
    if (queueReadyEntries === null) {
      queueReadyEntries = [];
      const queueDir = inboxSubChildren.find(
        (c) => c.mimeType === 'application/vnd.google-apps.folder' && c.name === 'queue'
      );
      if (queueDir) {
        const qChildren = await gdriveListChildren(queueDir.id);
        const readyDir = qChildren.find(
          (c) => c.mimeType === 'application/vnd.google-apps.folder' && c.name === 'ready'
        );
        if (readyDir) {
          const readyBatches = await gdriveListChildren(readyDir.id);
          for (const entry of readyBatches) {
            if (entry.mimeType === 'application/vnd.google-apps.folder') {
              const inner = await gdriveListChildren(entry.id);
              for (const f of inner) {
                if (f.mimeType !== 'application/vnd.google-apps.folder') {
                  queueReadyEntries.push({
                    key: `${entry.name}/${f.name}`,
                    item: f,
                  });
                }
              }
            } else {
              queueReadyEntries.push({ key: entry.name, item: entry });
            }
          }
        }
      }
    }
    return queueReadyEntries;
  };

  const getArchiveDirectFiles = async (folder) => {
    if (!archiveDirectFileMap.has(folder)) {
      const sub = archiveSubChildren.find((c) => c.name === folder);
      archiveDirectFileMap.set(folder, sub ? await gdriveListChildren(sub.id) : []);
    }
    return archiveDirectFileMap.get(folder);
  };

  const getLegacyArchiveFiles = async (folder) => {
    if (legacyArchiveFiles === null) {
      legacyArchiveFiles = [];
      const datedFolders = archiveSubChildren
        .filter(
          (c) =>
            c.mimeType === 'application/vnd.google-apps.folder' &&
            !SUBFOLDERS.includes(c.name)
        )
        .sort((a, b) => b.name.localeCompare(a.name));
      for (const df of datedFolders) {
        const innerDirs = await gdriveListChildren(df.id);
        for (const inner of innerDirs) {
          if (SUBFOLDERS.includes(inner.name)) {
            const files = await gdriveListChildren(inner.id);
            for (const f of files) {
              legacyArchiveFiles.push({
                folder: inner.name,
                key: `${df.name}/${inner.name}/${f.name}`,
                item: f,
              });
            }
          }
        }
      }
    }
    return legacyArchiveFiles.filter((e) => e.folder === folder);
  };

  const manifest = await readPullManifest();

  for (const bucket of buckets) {
    const orderRecord = {
      engine: bucket.engine,
      updatedAt: new Date().toISOString(),
      fromInbox: [],
      fromArchive: [],
    };

    for (const ref of bucket.refs) {
      const inboxItems = await getInboxFiles(ref.folder);
      const inboxName = findMatchingCandidate(
        ref,
        inboxItems.map((f) => f.name)
      );

      let matchedItem = null;
      let sourceKind = null;
      let sourceLabel = '';

      if (inboxName) {
        matchedItem = inboxItems.find((f) => f.name === inboxName) ?? null;
        sourceKind = '01-INBOX';
        sourceLabel = `01-INBOX/${ref.folder}/${inboxName}`;
      } else {
        const queueEntries = await getQueueReadyFiles();
        const queueKey = findMatchingCandidate(
          ref,
          queueEntries.map((e) => e.key)
        );
        if (queueKey) {
          const found = queueEntries.find((e) => e.key === queueKey);
          matchedItem = found?.item ?? null;
          sourceKind = '01-INBOX/queue';
          sourceLabel = `01-INBOX/queue/ready/${queueKey}`;
        } else {
          const directItems = await getArchiveDirectFiles(ref.folder);
          const directName = findMatchingCandidate(
            ref,
            directItems.map((f) => f.name)
          );
          if (directName) {
            matchedItem = directItems.find((f) => f.name === directName) ?? null;
            sourceKind = '03-ARCHIVE';
            sourceLabel = `03-ARCHIVE/${ref.folder}/${directName}`;
          } else {
            const legacyEntries = await getLegacyArchiveFiles(ref.folder);
            const legacyKey = findMatchingCandidate(
              ref,
              legacyEntries.map((e) => e.key)
            );
            if (legacyKey) {
              const found = legacyEntries.find((e) => e.key === legacyKey);
              matchedItem = found?.item ?? null;
              sourceKind = '03-ARCHIVE';
              sourceLabel = `03-ARCHIVE/${legacyKey}`;
            }
          }
        }
      }

      if (!matchedItem) {
        console.warn(
          `[media:pull] WARNING: "${ref.raw}" not found in 01-INBOX/${ref.folder}/, 01-INBOX/queue/ready/, or 03-ARCHIVE/`
        );
        continue;
      }

      const matchedDest = path.join(mediaRoot, ref.folder, matchedItem.name);
      console.log(`[media:pull] (${sourceKind} via gdrive) ${sourceLabel} -> ${matchedDest}`);
      await gdriveDownload(matchedItem.id, matchedDest);

      if (ref.ext && matchedItem.name.toLowerCase() !== ref.fileName.toLowerCase()) {
        const requestedDest = path.join(mediaRoot, ref.folder, ref.fileName);
        console.log(
          `[media:pull] resolved extension mismatch (${ref.fileName} -> ${matchedItem.name}); mirroring to ${requestedDest}`
        );
        await copyFile(matchedDest, requestedDest);
      }

      const relMatched = `${ref.folder}/${matchedItem.name}`;
      if (sourceKind === '01-INBOX') {
        if (!orderRecord.fromInbox.includes(relMatched)) orderRecord.fromInbox.push(relMatched);
      } else {
        if (!orderRecord.fromArchive.includes(relMatched)) orderRecord.fromArchive.push(relMatched);
      }
    }

    manifest.orders[bucket.orderId] = orderRecord;
  }

  await writePullManifest(manifest);
}

async function pullMedia(remote, args) {
  const mediaRoot = path.join(REPO_ROOT, '.cache', 'media');
  for (const sub of SUBFOLDERS) {
    await mkdir(path.join(mediaRoot, sub), { recursive: true });
  }

  const buckets = await collectTargetPullRequests(args);
  const totalRefs = buckets.reduce((acc, b) => acc + b.refs.length, 0);

  if (totalRefs === 0) {
    console.log('[media:pull] no external Drive media referenced by active order(s).');
    await ensureTactileFoley();
    return;
  }

  const status = isRcloneConfigured(remote);
  if (status.ready) {
    await pullSelectiveViaRclone(remote, buckets, mediaRoot);
  } else if (isGdriveCliReady()) {
    console.log(
      `[media:pull] rclone unavailable (${status.reason}); using authenticated gdrive CLI for selective pull.`
    );
    await pullSelectiveViaGdrive(buckets, mediaRoot);
  } else {
    console.log(
      `[media:pull] notice: ${status.reason} and gdrive CLI unavailable. Created empty .cache/media/{audio,images,videos} and skipping remote sync.`
    );
  }

  await ensureTactileFoley();
}

async function resolveTargetEngine(args) {
  if (typeof args.engine === 'string') return args.engine;
  const active = await detectActiveEngines();
  if (active.length === 0) {
    throw new Error('No active order found in orders/active/');
  }
  return active[0];
}

async function stageDeliverables(engine, order, outDir, spec) {
  const stageDir = path.join(REPO_ROOT, '.cache', 'delivery-stage', engine, spec.folderCode);
  await rm(stageDir, { recursive: true, force: true });
  await mkdir(stageDir, { recursive: true });

  const outFiles = await readdir(outDir);
  const stageMap = {
    engine,
    orderId: order.orderId,
    brand: order.brand,
    division: order.division || '',
    locale: order.locale,
    spec,
    items: [],
  };

  if (engine === 'visual' && order.mode === 'social-batch') {
    const items = order.items ?? [];
    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const postCode = resolveItemPostCode(item.id, idx);

      if (item.kind === 'seamless-carousel') {
        const slidePrefix = `${item.id}_slide-`;
        const matchedSlides = outFiles
          .filter((name) => name.startsWith(slidePrefix) && name.toLowerCase().endsWith('.png'))
          .sort((a, b) => {
            const na = Number(a.match(/_slide-(\d+)/i)?.[1] || 0);
            const nb = Number(b.match(/_slide-(\d+)/i)?.[1] || 0);
            return na - nb;
          });
        if (matchedSlides.length === 0) {
          throw new Error(`No rendered slides found for carousel "${item.id}" in ${outDir}`);
        }
        const mappedSlides = [];
        for (let sIdx = 0; sIdx < matchedSlides.length; sIdx++) {
          const slideNum = Number(matchedSlides[sIdx].match(/_slide-(\d+)/i)?.[1] || sIdx + 1);
          const cleanName = formatVisualFileName({
            postCode,
            slideIndex: slideNum,
            divPrefix: spec.divisionPrefix,
            itemId: item.id,
          });
          await copyFile(path.join(outDir, matchedSlides[sIdx]), path.join(stageDir, cleanName));
          mappedSlides.push({
            slideIndex: slideNum,
            sourceName: matchedSlides[sIdx],
            fileName: cleanName,
          });
        }
        stageMap.items.push({
          itemId: item.id,
          postCode,
          kind: 'carousel',
          slides: mappedSlides,
        });
      } else if (item.kind === 'brand-book') {
        const matched = outFiles.filter((name) => name.startsWith(item.id));
        const mappedFiles = [];
        for (const f of matched) {
          await copyFile(path.join(outDir, f), path.join(stageDir, f));
          mappedFiles.push(f);
        }
        stageMap.items.push({
          itemId: item.id,
          postCode,
          kind: 'brand-book',
          files: mappedFiles,
        });
      } else {
        const srcName = `${item.id}.png`;
        const srcPath = path.join(outDir, srcName);
        if (!(await fileExists(srcPath))) {
          throw new Error(`Rendered single PNG missing for "${item.id}": ${srcPath}`);
        }
        const cleanName = formatVisualFileName({
          postCode,
          slideIndex: null,
          divPrefix: spec.divisionPrefix,
          itemId: item.id,
        });
        await copyFile(srcPath, path.join(stageDir, cleanName));
        stageMap.items.push({
          itemId: item.id,
          postCode,
          kind: 'single',
          fileName: cleanName,
        });
      }
    }
  } else if (engine === 'motion') {
    if (Array.isArray(order.reels) && order.reels.length > 0) {
      for (const reel of order.reels) {
        const expectedMp4 = `${reel.id}.mp4`;
        if (!outFiles.includes(expectedMp4)) {
          throw new Error(`Rendered MP4 missing for reel "${reel.id}": ${path.join(outDir, expectedMp4)}`);
        }
        const reelCode = String(reel.code || '').trim().toUpperCase();
        const { videoFileName, coverFileName } = formatMotionFileNames({
          batchCode: reelCode,
          divPrefix: spec.divisionPrefix,
          topicSlug: reel.slug,
          maxSlugLen: 20,
        });
        const stageVideoPath = path.join(stageDir, videoFileName);
        await copyFile(path.join(outDir, expectedMp4), stageVideoPath);

        const expectedCover = `${reel.id}_cover.png`;
        const stageCoverPath = path.join(stageDir, coverFileName);
        let durationSec = 0;
        if (outFiles.includes(expectedCover)) {
          await copyFile(path.join(outDir, expectedCover), stageCoverPath);
          durationSec = getVideoDurationSec(stageVideoPath);
        } else {
          const extracted = await extractReelCoverPng(stageVideoPath, stageCoverPath);
          durationSec = extracted.durationSec;
        }

        stageMap.items.push({
          itemId: reel.id,
          postCode: reelCode,
          kind: 'motion-reel',
          videoFileName,
          coverFileName,
          durationSec,
        });
      }
    } else {
      const expectedMp4 = `${order.orderId}.mp4`;
      const mp4Name = outFiles.includes(expectedMp4)
        ? expectedMp4
        : outFiles.find((name) => name.toLowerCase().endsWith('.mp4'));
      if (!mp4Name) {
        throw new Error(`No rendered .mp4 found in ${outDir}`);
      }
      const { videoFileName, coverFileName } = formatMotionFileNames({
        batchCode: spec.batchCode,
        divPrefix: spec.divisionPrefix,
        topicSlug: spec.topicSlug,
      });
      const stageVideoPath = path.join(stageDir, videoFileName);
      await copyFile(path.join(outDir, mp4Name), stageVideoPath);

      const activeMotionDir = path.join(REPO_ROOT, 'orders', 'active', 'motion');
      const activeFiles = (await fileExists(activeMotionDir)) ? await readdir(activeMotionDir) : [];
      const existingCoverInOut = outFiles.find((n) => /(?:^|_)cover\.png$/i.test(n));
      const existingCoverInOrder = activeFiles.find((n) => /(?:^|_)cover\.png$/i.test(n));

      const stageCoverPath = path.join(stageDir, coverFileName);
      let durationSec = 0;
      if (existingCoverInOut) {
        await copyFile(path.join(outDir, existingCoverInOut), stageCoverPath);
        durationSec = getVideoDurationSec(stageVideoPath);
      } else if (existingCoverInOrder) {
        await copyFile(path.join(activeMotionDir, existingCoverInOrder), stageCoverPath);
        durationSec = getVideoDurationSec(stageVideoPath);
      } else {
        const extracted = await extractReelCoverPng(stageVideoPath, stageCoverPath);
        durationSec = extracted.durationSec;
      }

      stageMap.items.push({
        itemId: order.orderId,
        postCode: spec.batchCode,
        kind: 'motion-reel',
        videoFileName,
        coverFileName,
        durationSec,
      });
    }
  } else {
    for (const f of outFiles) {
      if (f.startsWith('.')) continue;
      await copyFile(path.join(outDir, f), path.join(stageDir, f));
    }
  }

  await writeFile(
    path.join(stageDir, '.stage-map.json'),
    `${JSON.stringify(stageMap, null, 2)}\n`,
    'utf8'
  );
  return { stageDir, stageMap };
}

const MONTH_ROOT_RESERVED = new Set([
  'social-posts',
  'motion-reels',
  'brand-identity',
  'manifests',
  'publishing-hub.html',
]);

export function collectOrderCanonicalTargets(engine, order, spec) {
  const divisionKey = normalizeDivisionKey({
    brand: order?.brand || '',
    division: order?.division || '',
    divisionPrefix: spec?.divisionPrefix || '',
    hint: spec?.folderCode || order?.orderId || '',
  });
  const targetKeySet = new Set();
  const targetCodes = [];

  if (engine === 'motion') {
    if (Array.isArray(order?.reels) && order.reels.length > 0) {
      for (const reel of order.reels) {
        const parsed =
          extractCanonicalCode(reel?.code, { preferredKind: 'reel' }) ||
          extractCanonicalCode(reel?.id, { preferredKind: 'reel' });
        if (parsed) {
          const key = `${divisionKey}::${parsed.mediaKind}::${parsed.canonicalCode}`;
          if (!targetKeySet.has(key)) {
            targetKeySet.add(key);
            targetCodes.push(parsed.canonicalCode);
          }
        }
      }
      return { divisionKey, mediaKind: 'reel', targetKeySet, targetCodes };
    }
    const parsed =
      extractCanonicalCode(spec?.batchCode, { preferredKind: 'reel' }) ||
      extractCanonicalCode(order?.orderId, { preferredKind: 'reel' });
    if (parsed) {
      targetKeySet.add(`${divisionKey}::${parsed.mediaKind}::${parsed.canonicalCode}`);
      targetCodes.push(parsed.canonicalCode);
    }
    return { divisionKey, mediaKind: 'reel', targetKeySet, targetCodes };
  }

  if (engine === 'visual' && order?.mode === 'social-batch') {
    const items = Array.isArray(order?.items) ? order.items : [];
    for (let idx = 0; idx < items.length; idx++) {
      const postCode = resolveItemPostCode(items[idx]?.id, idx);
      const parsed = extractCanonicalCode(postCode, { preferredKind: 'post' });
      if (parsed) {
        const key = `${divisionKey}::${parsed.mediaKind}::${parsed.canonicalCode}`;
        if (!targetKeySet.has(key)) {
          targetKeySet.add(key);
          targetCodes.push(parsed.canonicalCode);
        }
      }
    }
    return { divisionKey, mediaKind: 'post', targetKeySet, targetCodes };
  }

  return { divisionKey, mediaKind: '', targetKeySet, targetCodes };
}

function makeUniqueQuarantineName(name, existingNamesSet) {
  if (!existingNamesSet.has(name)) {
    existingNamesSet.add(name);
    return name;
  }
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const ext = path.posix.extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  let candidate = `${stem}_sup-${stamp}${ext}`;
  let n = 1;
  while (existingNamesSet.has(candidate)) {
    candidate = `${stem}_sup-${stamp}-${n}${ext}`;
    n += 1;
  }
  existingNamesSet.add(candidate);
  return candidate;
}

export async function quarantineSupersededDeliveries({
  drive,
  engine,
  order,
  spec,
  dryRun = false,
}) {
  const { divisionKey, mediaKind, targetKeySet, targetCodes } = collectOrderCanonicalTargets(
    engine,
    order,
    spec
  );
  if (targetKeySet.size === 0) {
    return { movedCount: 0, moved: [] };
  }

  const monthRelPath = spec.monthRelPath;
  const supersededRoot = `${monthRelPath}/${SUPERSEDED_DIR_NAME}`;
  const moved = [];
  const existingDestCache = new Map();

  async function getDestNameSet(destParentRel) {
    if (!existingDestCache.has(destParentRel)) {
      const entries = await drive.lsJson(destParentRel);
      existingDestCache.set(destParentRel, new Set(entries.map((e) => e.name)));
    }
    return existingDestCache.get(destParentRel);
  }

  async function quarantineEntry(srcRel, destSubParentRel, origName) {
    const destParentRel = destSubParentRel
      ? `${supersededRoot}/${destSubParentRel}`
      : supersededRoot;
    const nameSet = await getDestNameSet(destParentRel);
    const uniqueName = makeUniqueQuarantineName(origName, nameSet);
    const destRel = `${destParentRel}/${uniqueName}`;
    console.log(
      `[media:quarantine-superseded] ${dryRun ? '(dry-run) ' : ''}${srcRel} -> ${destRel}`
    );
    if (!dryRun) {
      await drive.movePath(srcRel, destRel);
    }
    moved.push({ srcRel, destRel });
  }

  function resolveFileDivisionKey(folderName, fileName) {
    const combined = normalizeDivisionKey({
      brand: order.brand,
      hint: `${folderName}/${fileName}`,
    });
    if (combined !== 'DEFAULT') return combined;
    const byFolder = normalizeDivisionKey({ brand: order.brand, hint: folderName });
    if (byFolder !== 'DEFAULT') return byFolder;
    return divisionKey === 'DEFAULT' ? 'DEFAULT' : 'DEFAULT';
  }

  const targetCodeSet = new Set(targetCodes);

  // 1. Scan category directory (social-posts or motion-reels) for superseded folders/files
  const categoryRel = `${monthRelPath}/${spec.category}`;
  const categoryEntries = await drive.lsJson(categoryRel);
  for (const entry of categoryEntries) {
    if (isIgnoredDeliveryName(entry.name) || entry.name === spec.folderCode) continue;

    if (entry.isDir) {
      const folderNameCodes = extractCanonicalCodesFromName(entry.name, {
        category: spec.category,
      });
      if (
        folderNameCodes.length > 0 &&
        !folderNameCodes.some((nc) => targetCodeSet.has(nc.canonicalCode))
      ) {
        continue;
      }

      const folderRel = `${categoryRel}/${entry.name}`;
      const childEntries = await drive.lsJson(folderRel);
      const childFiles = childEntries.filter((c) => !c.isDir && !isIgnoredDeliveryName(c.name));
      const matchedFiles = [];
      let parsedCanonicalFilesCount = 0;

      for (const cf of childFiles) {
        const parsed = extractCanonicalCode(cf.name, { preferredKind: mediaKind });
        if (!parsed) continue;
        parsedCanonicalFilesCount += 1;
        const fileDivKey = resolveFileDivisionKey(entry.name, cf.name);
        const canonicalKey = `${fileDivKey}::${parsed.mediaKind}::${parsed.canonicalCode}`;
        if (targetKeySet.has(canonicalKey)) {
          matchedFiles.push(cf);
        }
      }

      if (
        parsedCanonicalFilesCount > 0 &&
        matchedFiles.length === parsedCanonicalFilesCount
      ) {
        await quarantineEntry(folderRel, spec.category, entry.name);
      } else if (childFiles.length === 0) {
        const nameCodes = folderNameCodes;
        const folderDivKey = normalizeDivisionKey({ brand: order.brand, hint: entry.name });
        if (
          nameCodes.length > 0 &&
          nameCodes.every((nc) =>
            targetKeySet.has(`${folderDivKey}::${nc.mediaKind}::${nc.canonicalCode}`)
          )
        ) {
          await quarantineEntry(folderRel, spec.category, entry.name);
        }
      } else if (matchedFiles.length > 0) {
        for (const mf of matchedFiles) {
          await quarantineEntry(`${folderRel}/${mf.name}`, `${spec.category}/${entry.name}`, mf.name);
        }
      }
    } else {
      const parsed = extractCanonicalCode(entry.name, { preferredKind: mediaKind });
      if (!parsed) continue;
      const fileDivKey = normalizeDivisionKey({ brand: order.brand, hint: entry.name });
      if (targetKeySet.has(`${fileDivKey}::${parsed.mediaKind}::${parsed.canonicalCode}`)) {
        await quarantineEntry(`${categoryRel}/${entry.name}`, spec.category, entry.name);
      }
    }
  }

  // 2. Scan month root for any stray/legacy loose files or folders matching target canonical codes
  const rootEntries = await drive.lsJson(monthRelPath);
  for (const entry of rootEntries) {
    if (isIgnoredDeliveryName(entry.name) || MONTH_ROOT_RESERVED.has(entry.name)) continue;
    const entryDivKey = normalizeDivisionKey({ brand: order.brand, hint: entry.name });
    const nameCodes = extractCanonicalCodesFromName(entry.name, { category: spec.category });
    if (
      nameCodes.length > 0 &&
      nameCodes.every((nc) =>
        targetKeySet.has(`${entryDivKey}::${nc.mediaKind}::${nc.canonicalCode}`)
      )
    ) {
      await quarantineEntry(`${monthRelPath}/${entry.name}`, '', entry.name);
    }
  }

  // 3. Scan manifests/ and quarantine any older manifest whose items are 100% superseded
  const manifestsRel = `${monthRelPath}/manifests`;
  const manifestEntries = (await drive.lsJson(manifestsRel)).filter(
    (e) =>
      !e.isDir &&
      e.name.endsWith('.json') &&
      !isIgnoredDeliveryName(e.name) &&
      e.name !== `${spec.folderCode}.json`
  );

  if (manifestEntries.length > 0) {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'studio-os-quarantine-'));
    try {
      if (typeof drive.downloadDir === 'function') {
        await drive.downloadDir(manifestsRel, tmpDir);
      }
      for (const mf of manifestEntries) {
        const localManifest = path.join(tmpDir, mf.name);
        if (!(await fileExists(localManifest))) {
          const downloaded = await drive.downloadFile(`${manifestsRel}/${mf.name}`, localManifest);
          if (!downloaded) continue;
        }
        let parsedManifest = null;
        try {
          parsedManifest = await readJson(localManifest);
        } catch {
          continue;
        }
        const mItems = Array.isArray(parsedManifest?.items) ? parsedManifest.items : [];
        if (mItems.length === 0) continue;
        const allSuperseded = mItems.every((it) => {
          const canonical = resolveCanonicalItemKey(it, parsedManifest);
          return targetKeySet.has(canonical.key);
        });
        if (allSuperseded) {
          await quarantineEntry(`${manifestsRel}/${mf.name}`, 'manifests', mf.name);
        }
      }
    } finally {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  console.log(
    `[media:quarantine-superseded] checked ${spec.monthRelPath} for ${targetCodes.length} canonical code(s) [${targetCodes.join(', ')}] -> quarantined ${moved.length} item(s).`
  );
  return { movedCount: moved.length, moved };
}

async function quarantineSupersededCmd(_remote, args) {
  const drive = createDriveClient({ preferRclone: true });
  const engine = await resolveTargetEngine(args);
  const order = await readJson(path.join(REPO_ROOT, 'orders', 'active', engine, 'order.json'));
  const spec = resolveDeliverySpec(engine, order);
  await quarantineSupersededDeliveries({
    drive,
    engine,
    order,
    spec,
    dryRun: Boolean(args['dry-run']),
  });
}

async function pushDeliveries(_remote, args) {
  const drive = createDriveClient({ preferRclone: true });
  const engine = await resolveTargetEngine(args);
  const order = await readJson(path.join(REPO_ROOT, 'orders', 'active', engine, 'order.json'));
  const outDir = path.join(REPO_ROOT, 'out', engine, order.orderId);
  if (!(await fileExists(outDir))) {
    throw new Error(`Rendered output directory not found: ${outDir}`);
  }

  const spec = resolveDeliverySpec(engine, order);
  const { stageDir } = await stageDeliverables(engine, order, outDir, spec);

  if (!args['skip-quarantine']) {
    await quarantineSupersededDeliveries({ drive, engine, order, spec });
  }

  console.log(
    `[media:push-deliveries] brand=${order.brand} deliveryMonth=${spec.deliveryMonth} folderCode=${spec.folderCode} dest=${spec.batchRelPath} (via ${drive.mode})`
  );
  await drive.uploadDir(stageDir, spec.batchRelPath);
}

async function archiveInbox(remote, args) {
  const status = isRcloneConfigured(remote);
  if (!status.ready) {
    throw new Error(`Cannot archive inbox media: ${status.reason}`);
  }

  const driveRoot = getDriveRoot(remote);
  const engine = await resolveTargetEngine(args);
  const order = await readJson(path.join(REPO_ROOT, 'orders', 'active', engine, 'order.json'));
  const mediaPaths = extractOrderMediaPaths(engine, order);
  const refs = mediaPaths.map(parseMediaRef).filter((r) => r && !r.isGenerated);

  if (refs.length === 0) {
    console.log(
      `[media:archive-inbox] no external media referenced by ${order.orderId}; nothing to move.`
    );
    return;
  }

  const manifest = await readPullManifest();
  const orderManifest = manifest.orders?.[order.orderId];
  const reusedFromArchive = new Set(orderManifest?.fromArchive ?? []);

  const inboxBase = `${driveRoot}/01-INBOX`;
  const inboxFilesByFolder = new Map();
  const getInboxFolder = (folder) => {
    if (!inboxFilesByFolder.has(folder)) {
      inboxFilesByFolder.set(folder, rcloneListFiles(`${inboxBase}/${folder}`, false));
    }
    return inboxFilesByFolder.get(folder);
  };

  const movedSet = new Set();

  for (const ref of refs) {
    const inboxCandidates = getInboxFolder(ref.folder);
    const matchedName = findMatchingCandidate(ref, inboxCandidates);

    if (!matchedName) {
      console.log(
        `[media:archive-inbox] ${ref.raw} is not in 01-INBOX (already in 03-ARCHIVE) — leaving archive intact.`
      );
      continue;
    }

    const relMatched = `${ref.folder}/${path.posix.basename(matchedName)}`;
    if (reusedFromArchive.has(relMatched)) {
      console.log(
        `[media:archive-inbox] ${relMatched} was sourced from 03-ARCHIVE — skipping move.`
      );
      continue;
    }

    if (movedSet.has(relMatched)) continue;
    movedSet.add(relMatched);

    // Move ONLY this commit's specific consumed file into flat reusable 03-ARCHIVE/{folder}/
    const src = `${inboxBase}/${relMatched}`;
    const dest = `${driveRoot}/03-ARCHIVE/${relMatched}`;
    if (process.env.STUDIO_QUIET_LOGS !== '1') {
      console.log(`[media:archive-inbox] rclone moveto ${src} -> ${dest}`);
    }

    const moveRes = spawnSync(
      'rclone',
      ['moveto', src, dest, '--tpslimit', '4', '--retries', '5'],
      { encoding: 'utf8' }
    );
    if (moveRes.status !== 0) {
      const stderr = moveRes.stderr || '';
      if (
        /source doesn't exist|directory not found|file not found|object not found/i.test(stderr)
      ) {
        continue;
      }
      throw new Error(`rclone moveto failed (exit ${moveRes.status})`);
    }
  }
}

async function main() {
  const { args, positional } = parseCliArgs();
  const cmd = positional[0] || 'pull';
  const remote = getRemoteName();

  if (cmd === 'pull') {
    await pullMedia(remote, args);
  } else if (cmd === 'quarantine-superseded') {
    await quarantineSupersededCmd(remote, args);
  } else if (cmd === 'push-deliveries') {
    await pushDeliveries(remote, args);
  } else if (cmd === 'archive-inbox') {
    await archiveInbox(remote, args);
  } else {
    throw new Error(
      `Unknown media-sync subcommand "${cmd}". Use pull, quarantine-superseded, push-deliveries, or archive-inbox.`
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main().catch((err) => {
    console.error(`[media-sync] error: ${err.message}`);
    process.exit(1);
  });
}
