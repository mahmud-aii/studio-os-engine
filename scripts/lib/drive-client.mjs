import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export function listConfiguredRemotes() {
  const binCheck = spawnSync('which', ['rclone'], { encoding: 'utf8' });
  if (binCheck.status !== 0) {
    return { installed: false, initialized: false, remotes: [] };
  }
  const listRes = spawnSync('rclone', ['listremotes'], { encoding: 'utf8' });
  if (listRes.status !== 0) {
    return { installed: true, initialized: false, remotes: [] };
  }
  const remotes = (listRes.stdout || '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/:$/, ''))
    .filter(Boolean);
  return { installed: true, initialized: true, remotes };
}

export function getRemoteName() {
  const explicit = process.env.RCLONE_REMOTE?.trim().replace(/:$/, '');
  if (explicit) return explicit;

  const { remotes } = listConfiguredRemotes();
  if (remotes.includes('gdrive')) return 'gdrive';
  if (remotes.length > 0) return remotes[0];
  return 'gdrive';
}

export function isRcloneConfigured(remote) {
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

export function isGdriveCliReady() {
  const binCheck = spawnSync('which', ['gdrive'], { encoding: 'utf8' });
  if (binCheck.status !== 0) return false;
  const authRes = spawnSync('gdrive', ['auth', 'status'], { encoding: 'utf8' });
  const combined = `${authRes.stdout || ''}\n${authRes.stderr || ''}`;
  return authRes.status === 0 && /Logged in/i.test(combined);
}

export function getDriveRoot(remote) {
  const override = process.env.STUDIO_DRIVE_ROOT?.trim().replace(/\/$/, '');
  if (override) return override;
  return `${remote}:Studio-OS-Drive`;
}

function normalizeRel(relPath) {
  return String(relPath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

async function withRetry(fn, attempts = 3, baseDelayMs = 800) {
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || err);
      const transient = /429|500|502|503|504|rate|timeout|econnreset|socket/i.test(msg);
      if (!transient || i === attempts - 1) break;
      await new Promise((r) => setTimeout(r, baseDelayMs * (i + 1)));
    }
  }
  throw lastErr;
}

function createRcloneClient(remote) {
  const driveRoot = getDriveRoot(remote);
  const rateArgs = ['--tpslimit', '8', '--retries', '5'];
  const quiet = process.env.STUDIO_QUIET_LOGS === '1';
  const transferStdio = quiet ? 'pipe' : 'inherit';
  const toRemote = (relPath) => {
    const clean = normalizeRel(relPath);
    return clean ? `${driveRoot}/${clean}` : driveRoot;
  };

  function runRcloneJson(args) {
    const res = spawnSync('rclone', [...args, ...rateArgs], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    if (res.status !== 0) {
      const errText = res.stderr || '';
      if (res.status === 3 || /directory not found|not found|doesn't exist/i.test(errText)) {
        return null;
      }
      throw new Error(`rclone ${args[0]} failed (${res.status})`);
    }
    return JSON.parse(res.stdout || '[]');
  }

  return {
    mode: 'rclone',
    remote,
    driveRoot,

    async ensureDir(relPath) {
      const target = toRemote(relPath);
      execFileSync('rclone', ['mkdir', target, ...rateArgs], { stdio: 'pipe' });
      return this.getFolderId(relPath);
    },

    async lsJson(relPath) {
      const items = runRcloneJson(['lsjson', toRemote(relPath)]);
      if (!Array.isArray(items)) return [];
      return items.map((item) => ({
        name: item.Name,
        id: item.ID || '',
        isDir: Boolean(item.IsDir),
        size: Number(item.Size || 0),
        mimeType: item.MimeType || '',
        modTime: item.ModTime || '',
      }));
    },

    async getFolderId(relPath) {
      const clean = normalizeRel(relPath);
      if (!clean) {
        const rootBase = path.posix.basename(driveRoot.replace(/^[^:]+:/, ''));
        const parentDrive = driveRoot.slice(0, driveRoot.length - rootBase.length).replace(/\/$/, '');
        const items = runRcloneJson(['lsjson', parentDrive || `${remote}:`, '--dirs-only']) || [];
        return items.find((i) => i.Name === rootBase)?.ID || '';
      }
      const parentRel = path.posix.dirname(clean);
      const targetName = path.posix.basename(clean);
      const parentItems =
        runRcloneJson([
          'lsjson',
          toRemote(parentRel === '.' ? '' : parentRel),
          '--dirs-only',
        ]) || [];
      return parentItems.find((i) => i.Name === targetName)?.ID || '';
    },

    async uploadFile(localPath, relFilePath) {
      const clean = normalizeRel(relFilePath);
      const parentRel = path.posix.dirname(clean);
      if (parentRel && parentRel !== '.') {
        execFileSync('rclone', ['mkdir', toRemote(parentRel), ...rateArgs], { stdio: 'pipe' });
      }
      execFileSync('rclone', ['copyto', localPath, toRemote(clean), ...rateArgs], {
        stdio: transferStdio,
      });
    },

    async uploadDir(localDir, relDirPath) {
      const clean = normalizeRel(relDirPath);
      execFileSync('rclone', ['mkdir', toRemote(clean), ...rateArgs], { stdio: 'pipe' });
      execFileSync(
        'rclone',
        ['copy', localDir, toRemote(clean), '--transfers', '8', '--exclude', '.*', ...rateArgs],
        {
          stdio: transferStdio,
        }
      );
    },

    async downloadFile(relFilePath, localPath) {
      const clean = normalizeRel(relFilePath);
      await mkdir(path.dirname(localPath), { recursive: true });
      const res = spawnSync('rclone', ['copyto', toRemote(clean), localPath, ...rateArgs], {
        encoding: 'utf8',
      });
      if (res.status !== 0) {
        const errText = res.stderr || '';
        if (res.status === 3 || res.status === 4 || /not found|doesn't exist/i.test(errText)) {
          return false;
        }
        throw new Error(`rclone copyto failed (${res.status})`);
      }
      return true;
    },

    async downloadDir(relDirPath, localDir) {
      const items = (await this.lsJson(relDirPath)).filter(
        (item) => !item.isDir && !item.name.startsWith('.') && !item.name.startsWith('_')
      );
      if (items.length === 0) return [];
      await mkdir(localDir, { recursive: true });
      execFileSync(
        'rclone',
        [
          'copy',
          toRemote(relDirPath),
          localDir,
          '--max-depth',
          '1',
          '--transfers',
          '8',
          '--exclude',
          '.*',
          '--exclude',
          '_*',
          '--exclude',
          '_*/**',
          ...rateArgs,
        ],
        {
          stdio: 'pipe',
        }
      );
      return items.map((i) => i.name);
    },

    async movePath(srcRel, destRel) {
      const srcClean = normalizeRel(srcRel);
      const destClean = normalizeRel(destRel);
      if (!srcClean || !destClean || srcClean === destClean) return false;
      const destParent = path.posix.dirname(destClean);
      if (destParent && destParent !== '.') {
        execFileSync('rclone', ['mkdir', toRemote(destParent), ...rateArgs], { stdio: 'pipe' });
      }
      execFileSync('rclone', ['moveto', toRemote(srcClean), toRemote(destClean), ...rateArgs], {
        stdio: transferStdio,
      });
      return true;
    },
  };
}

function createGdriveClient() {
  let rootId = null;
  const folderIdCache = new Map();

  function runGdriveJson(args) {
    const res = spawnSync('gdrive', [...args, '--json'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    if (res.status !== 0) {
      throw new Error(`gdrive ${args.join(' ')} failed (${res.status}): ${res.stderr || res.stdout}`);
    }
    const trimmed = (res.stdout || '').trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return JSON.parse(trimmed);
    }
    const idMatch = trimmed.match(/\bID:\s*([A-Za-z0-9_-]{10,})|\(([A-Za-z0-9_-]{20,})\)/);
    return {
      raw: trimmed,
      id: idMatch?.[1] || idMatch?.[2] || '',
    };
  }

  async function getRootId() {
    if (rootId) return rootId;
    const overrideName = process.env.STUDIO_DRIVE_ROOT_NAME?.trim() || 'Studio-OS-Drive';
    const hits = await withRetry(() =>
      runGdriveJson(['readonly', 'search', '--name-exact', overrideName])
    );
    const folder = (hits || []).find(
      (item) => item.mimeType === 'application/vnd.google-apps.folder'
    );
    if (!folder) {
      throw new Error(`Could not locate "${overrideName}" folder via gdrive CLI`);
    }
    rootId = folder.id;
    folderIdCache.set('', rootId);
    return rootId;
  }

  async function listFolderById(folderId) {
    const items = await withRetry(() => runGdriveJson(['readonly', 'ls', folderId]));
    return Array.isArray(items) ? items : [];
  }

  async function resolveFolderId(relPath, createIfMissing = false) {
    const clean = normalizeRel(relPath);
    if (folderIdCache.has(clean)) {
      return folderIdCache.get(clean);
    }
    const baseRoot = await getRootId();
    if (!clean) return baseRoot;

    const parts = clean.split('/').filter(Boolean);
    let currentId = baseRoot;
    let built = '';

    for (const seg of parts) {
      built = built ? `${built}/${seg}` : seg;
      if (folderIdCache.has(built)) {
        currentId = folderIdCache.get(built);
        continue;
      }
      const children = await listFolderById(currentId);
      let child = children.find(
        (c) => c.mimeType === 'application/vnd.google-apps.folder' && c.name === seg
      );
      if (!child) {
        if (!createIfMissing) return null;
        const created = await withRetry(() =>
          runGdriveJson(['mutate', 'mkdir', seg, '--parent', currentId])
        );
        if (created && created.id) {
          child = created;
        } else {
          const refreshed = await listFolderById(currentId);
          child = refreshed.find(
            (c) => c.mimeType === 'application/vnd.google-apps.folder' && c.name === seg
          );
        }
        if (!child?.id) {
          throw new Error(`Failed to create Drive folder "${built}"`);
        }
      }
      currentId = child.id;
      folderIdCache.set(built, currentId);
    }
    return currentId;
  }

  return {
    mode: 'gdrive',
    remote: 'gdrive-cli',
    driveRoot: 'Studio-OS-Drive',

    clearCache() {
      folderIdCache.clear();
      if (rootId) folderIdCache.set('', rootId);
    },

    async getRootId() {
      return getRootId();
    },

    async ensureDir(relPath) {
      return resolveFolderId(relPath, true);
    },

    async lsJsonById(folderId) {
      const items = await listFolderById(folderId);
      return items.map((x) => ({
        name: x.name,
        id: x.id,
        isDir: x.mimeType === 'application/vnd.google-apps.folder',
        size: Number(x.size || 0),
        mimeType: x.mimeType || '',
        modTime: x.modifiedTime || '',
      }));
    },

    async lsJson(relPath) {
      const folderId = await resolveFolderId(relPath, false);
      if (!folderId) return [];
      return this.lsJsonById(folderId);
    },

    async getFolderId(relPath) {
      return (await resolveFolderId(relPath, false)) || '';
    },

    async uploadFile(localPath, relFilePath, mimeType = '') {
      const clean = normalizeRel(relFilePath);
      const parentRel = path.posix.dirname(clean);
      const targetName = path.posix.basename(clean);
      const parentId = await resolveFolderId(parentRel === '.' ? '' : parentRel, true);
      const existingList = await this.lsJsonById(parentId);
      const existing = existingList.find((item) => !item.isDir && item.name === targetName);

      let srcPath = localPath;
      let tmpDir = null;
      try {
        if (!existing && path.basename(localPath) !== targetName) {
          tmpDir = await mkdtemp(path.join(os.tmpdir(), 'studio-os-up-'));
          srcPath = path.join(tmpDir, targetName);
          await copyFile(localPath, srcPath);
        }
        const mimeArgs = mimeType ? ['--mime-type', mimeType] : [];
        if (existing) {
          return await withRetry(() =>
            runGdriveJson(['mutate', 'update', existing.id, srcPath, ...mimeArgs])
          );
        }
        return await withRetry(() =>
          runGdriveJson(['mutate', 'upload', srcPath, '--parent', parentId, ...mimeArgs])
        );
      } finally {
        if (tmpDir) {
          await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        }
      }
    },

    async uploadDir(localDir, relDirPath) {
      const clean = normalizeRel(relDirPath);
      const parentId = await resolveFolderId(clean, true);
      const existingList = await this.lsJsonById(parentId);
      const existingByName = new Map(
        existingList.filter((i) => !i.isDir).map((i) => [i.name, i.id])
      );

      const entries = await readdir(localDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || entry.name.startsWith('.')) continue;
        const absFile = path.join(localDir, entry.name);
        const existingId = existingByName.get(entry.name);
        if (existingId) {
          await withRetry(() => runGdriveJson(['mutate', 'update', existingId, absFile]));
        } else {
          await withRetry(() =>
            runGdriveJson(['mutate', 'upload', absFile, '--parent', parentId])
          );
        }
      }
    },

    async downloadFileById(fileId, localPath) {
      await mkdir(path.dirname(localPath), { recursive: true });
      await withRetry(() => {
        const res = spawnSync('gdrive', ['readonly', 'download', fileId, '--out', localPath], {
          encoding: 'utf8',
        });
        if (res.status !== 0) {
          throw new Error(`gdrive download ${fileId} failed: ${res.stderr || res.stdout}`);
        }
      });
    },

    async downloadFile(relFilePath, localPath) {
      const clean = normalizeRel(relFilePath);
      const parentRel = path.posix.dirname(clean);
      const fileName = path.posix.basename(clean);
      const list = await this.lsJson(parentRel === '.' ? '' : parentRel);
      const found = list.find((item) => !item.isDir && item.name === fileName);
      if (!found) return false;
      await this.downloadFileById(found.id, localPath);
      return true;
    },

    async downloadDir(relDirPath, localDir) {
      const list = (await this.lsJson(relDirPath)).filter(
        (item) => !item.isDir && !item.name.startsWith('.') && !item.name.startsWith('_')
      );
      if (list.length === 0) return [];
      await mkdir(localDir, { recursive: true });
      for (const item of list) {
        await this.downloadFileById(item.id, path.join(localDir, item.name));
      }
      return list.map((i) => i.name);
    },

    async moveItem(itemId, newParentId) {
      const res = await withRetry(() => runGdriveJson(['mutate', 'mv', itemId, newParentId]));
      this.clearCache();
      return res;
    },

    async renameItem(itemId, newName) {
      const res = await withRetry(() => runGdriveJson(['mutate', 'rename', itemId, newName]));
      this.clearCache();
      return res;
    },

    async movePath(srcRel, destRel) {
      const srcClean = normalizeRel(srcRel);
      const destClean = normalizeRel(destRel);
      if (!srcClean || !destClean || srcClean === destClean) return false;

      const srcParentRel = path.posix.dirname(srcClean);
      const srcName = path.posix.basename(srcClean);
      const srcItems = await this.lsJson(srcParentRel === '.' ? '' : srcParentRel);
      const srcEntry = srcItems.find((i) => i.name === srcName);
      if (!srcEntry?.id) return false;

      const destParentRel = path.posix.dirname(destClean);
      const destName = path.posix.basename(destClean);
      const destParentId = await resolveFolderId(destParentRel === '.' ? '' : destParentRel, true);

      await this.moveItem(srcEntry.id, destParentId);
      if (destName !== srcName) {
        await this.renameItem(srcEntry.id, destName);
      }
      return true;
    },
  };
}

export function createDriveClient({ preferRclone = true } = {}) {
  const remote = getRemoteName();
  const rcloneStatus = isRcloneConfigured(remote);
  if (preferRclone && rcloneStatus.ready) {
    return createRcloneClient(remote);
  }
  if (isGdriveCliReady()) {
    return createGdriveClient();
  }
  if (rcloneStatus.ready) {
    return createRcloneClient(remote);
  }
  throw new Error(
    `No Drive transport configured (${rcloneStatus.reason}; gdrive CLI unavailable)`
  );
}
