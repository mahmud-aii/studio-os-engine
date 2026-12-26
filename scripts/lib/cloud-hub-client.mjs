import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO_ROOT, fileExists, readJson } from '../order-check.mjs';
import { loadBrandMetaSync } from './brand-meta.mjs';

export const BRAND_CONTACT_DEFAULTS = {};

export function resolveBrandContacts(brand) {
  return BRAND_CONTACT_DEFAULTS[brand] || loadBrandMetaSync(brand).contact || {};
}

const MAX_MANIFEST_CHUNK_BYTES = 235 * 1024;
const REQUEST_TIMEOUT_MS = 25000;

export function buildGoogleFontsHref(tokens) {
  const arFont = tokens.typography?.scripts?.arabic?.heading || 'IBM Plex Sans Arabic';
  const latinFont = tokens.typography?.scripts?.latin?.heading || 'Plus Jakarta Sans';
  const enc = (f) => encodeURIComponent(f).replace(/%20/g, '+');
  const families = new Set([
    `${enc(arFont)}:wght@400;500;600;700`,
    `${enc(latinFont)}:wght@500;600;700`,
    'JetBrains+Mono:wght@500;600',
  ]);
  return `https://fonts.googleapis.com/css2?${Array.from(families)
    .map((f) => `family=${f}`)
    .join('&')}&display=swap`;
}

export function buildDivisionColorsMap(tokens) {
  const map = {};
  const divs = tokens.divisions || {};
  const prefixes = loadBrandMetaSync(tokens.brandId).divisionPrefixes || {};
  for (const [divSlug, prefix] of Object.entries(prefixes)) {
    const accent = divs[divSlug]?.palette?.accent || tokens.palette?.accent;
    if (prefix && accent) {
      map[prefix] = accent;
    }
  }
  return map;
}

export function extractSavedOverridesFromHtml(htmlText) {
  if (!htmlText) return {};
  const match = String(htmlText).match(
    /\/\*__HUB_SAVED_OVERRIDES_START__\*\/[\s\S]*?window\.HUB_SAVED_OVERRIDES\s*=\s*([\s\S]*?);\s*\/\*__HUB_SAVED_OVERRIDES_END__\*\//
  );
  if (!match || !match[1]) return {};
  try {
    const parsed = JSON.parse(match[1]);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadEnvIfNeeded() {
  for (const fname of ['.env', '.env.local']) {
    const envPath = path.join(REPO_ROOT, fname);
    if (!existsSync(envPath)) continue;
    const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
      if (process.env[key] !== undefined && process.env[key] !== '') continue;
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

export function normalizeHubApiUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/\/api\.php(\?.*)?$/i.test(trimmed)) {
    return trimmed.split('?')[0];
  }
  return `${trimmed.replace(/\/+$/, '')}/api.php`;
}

export function getCloudHubConfig() {
  loadEnvIfNeeded();
  const apiUrl = normalizeHubApiUrl(process.env.HUB_API_URL);
  const syncToken = String(process.env.HUB_SYNC_TOKEN || '').trim();
  return {
    enabled: Boolean(apiUrl && syncToken),
    apiUrl,
    syncToken,
  };
}

export async function buildBrandPayload(brand) {
  const brandDir = path.join(REPO_ROOT, 'brands', brand);
  const tokensPath = path.join(brandDir, 'tokens.json');
  if (!(await fileExists(tokensPath))) {
    throw new Error(`Brand tokens not found at ${tokensPath}`);
  }
  const tokens = await readJson(tokensPath);
  const locale = tokens.defaultLocale || 'ar';
  const logoRel = tokens.glossary?.[locale]?.logoOnDark || tokens.glossary?.[locale]?.logo || '';
  let logoSvg = '';
  if (logoRel) {
    const absLogo = path.join(brandDir, logoRel);
    if (await fileExists(absLogo)) {
      logoSvg = (await readFile(absLogo, 'utf8')).replace(/<\?xml[^>]*\?>\s*/i, '').trim();
    }
  }

  const contacts = resolveBrandContacts(brand);
  const defaultContact = contacts.default || {
    domain: `${brand}.com`,
    whatsapp: '',
  };

  const divisions = {};
  for (const [divKey, divObj] of Object.entries(tokens.divisions || {})) {
    const divLogoRel = divObj.glossary?.[locale]?.logoOnDark || divObj.glossary?.[locale]?.logo || '';
    let divSvg = '';
    if (divLogoRel) {
      const absDivLogo = path.join(brandDir, divLogoRel);
      if (await fileExists(absDivLogo)) {
        divSvg = (await readFile(absDivLogo, 'utf8')).replace(/<\?xml[^>]*\?>\s*/i, '').trim();
      }
    }
    const divContact = contacts[divKey] || defaultContact;
    divisions[divKey] = {
      displayName: divObj.displayName || divKey,
      arabicName: divObj.glossary?.[locale]?.officialName || tokens.glossary?.[locale]?.officialName || brand,
      domain: divContact.domain,
      whatsapp: divContact.whatsapp,
      palette: divObj.palette || {},
      logoSvg: divSvg,
    };
  }

  return {
    brand,
    displayName: tokens.displayName || brand,
    arabicName: tokens.glossary?.[locale]?.officialName || tokens.displayName || brand,
    domain: defaultContact.domain,
    whatsapp: defaultContact.whatsapp,
    palette: tokens.palette || {},
    typography: {
      arabicHeading: tokens.typography?.scripts?.arabic?.heading || 'IBM Plex Sans Arabic',
      latinHeading: tokens.typography?.scripts?.latin?.heading || 'Plus Jakarta Sans',
      mono: tokens.typography?.scripts?.arabic?.mono || 'JetBrains Mono',
      googleFontsHref: buildGoogleFontsHref(tokens),
    },
    logoSvg,
    divisionColors: buildDivisionColorsMap(tokens),
    divisions,
  };
}

export function mergeOverridesByTimestamp(baseOverrides = {}, incomingOverrides = {}) {
  const merged = {};
  const keys = new Set([
    ...Object.keys(baseOverrides || {}),
    ...Object.keys(incomingOverrides || {}),
  ]);
  for (const key of keys) {
    const a = baseOverrides?.[key];
    const b = incomingOverrides?.[key];
    if (!a && b && typeof b === 'object') {
      merged[key] = { ...b };
    } else if (a && !b && typeof a === 'object') {
      merged[key] = { ...a };
    } else if (a && b && typeof a === 'object' && typeof b === 'object') {
      const aTime = Date.parse(a.updatedAt || '') || 0;
      const bTime = Date.parse(b.updatedAt || '') || 0;
      merged[key] = bTime >= aTime ? { ...a, ...b } : { ...b, ...a };
    }
  }
  return merged;
}

async function requestHubApi(cfg, { method = 'GET', action, query = {}, body = null }) {
  if (!cfg?.enabled) {
    throw new Error('Cloud Hub config missing (HUB_API_URL / HUB_SYNC_TOKEN)');
  }
  const url = new URL(cfg.apiUrl);
  url.searchParams.set('action', action);
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }

  const headers = {
    Authorization: `Bearer ${cfg.syncToken}`,
  };
  const init = {
    method,
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  };
  if (body !== null) {
    headers['Content-Type'] = 'application/json; charset=utf-8';
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }

  const attempts = 3;
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url.toString(), init);
      const text = await res.text();
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
      if (!res.ok || !parsed?.ok) {
        const errMsg = parsed?.message || parsed?.error || text.slice(0, 200) || `HTTP ${res.status}`;
        const retryable = res.status >= 500 || res.status === 429;
        const err = new Error(`Cloud Hub ${action} failed (${res.status}): ${errMsg}`);
        if (!retryable || i === attempts - 1) throw err;
        lastErr = err;
      } else {
        return parsed;
      }
    } catch (err) {
      lastErr = err;
      if (i === attempts - 1 || /failed \(4\d\d\)/.test(String(err?.message || ''))) {
        throw err;
      }
    }
    await new Promise((r) => setTimeout(r, 700 * (i + 1)));
  }
  throw lastErr;
}

export async function pingCloudHub(cfg) {
  return requestHubApi(cfg, { method: 'GET', action: 'ping' });
}

export async function pushBrandToCloudHub(cfg, brandPayload) {
  return requestHubApi(cfg, {
    method: 'POST',
    action: 'push_brand',
    body: brandPayload,
  });
}

export async function pushManifestToCloudHub(cfg, manifest) {
  const fullPayload = {
    brand: manifest.brand,
    deliveryMonth: manifest.deliveryMonth,
    folderCode: manifest.folderCode,
    mode: 'replace',
    manifest,
  };
  const fullBody = JSON.stringify(fullPayload);
  const fullBytes = Buffer.byteLength(fullBody, 'utf8');

  if (fullBytes <= MAX_MANIFEST_CHUNK_BYTES || (manifest.items || []).length <= 1) {
    await requestHubApi(cfg, {
      method: 'POST',
      action: 'push_manifest',
      body: fullBody,
    });
    return {
      chunksSent: 1,
      maxChunkBytes: fullBytes,
      itemCount: (manifest.items || []).length,
    };
  }

  const items = manifest.items || [];
  const baseManifest = { ...manifest, items: [] };
  let chunksSent = 0;
  let maxChunkBytes = 0;
  let idx = 0;

  while (idx < items.length) {
    const chunkItems = [];
    while (idx < items.length) {
      const candidateItems = [...chunkItems, items[idx]];
      const mode = chunksSent === 0 ? 'replace' : 'append';
      const candidateBody = JSON.stringify({
        brand: manifest.brand,
        deliveryMonth: manifest.deliveryMonth,
        folderCode: manifest.folderCode,
        mode,
        manifest: { ...baseManifest, items: candidateItems },
      });
      const candidateBytes = Buffer.byteLength(candidateBody, 'utf8');
      if (candidateBytes > MAX_MANIFEST_CHUNK_BYTES && chunkItems.length > 0) {
        break;
      }
      chunkItems.push(items[idx]);
      idx += 1;
      if (candidateBytes > MAX_MANIFEST_CHUNK_BYTES) {
        break;
      }
    }

    const mode = chunksSent === 0 ? 'replace' : 'append';
    const chunkBody = JSON.stringify({
      brand: manifest.brand,
      deliveryMonth: manifest.deliveryMonth,
      folderCode: manifest.folderCode,
      mode,
      manifest: { ...baseManifest, items: chunkItems },
    });
    const chunkBytes = Buffer.byteLength(chunkBody, 'utf8');
    maxChunkBytes = Math.max(maxChunkBytes, chunkBytes);

    await requestHubApi(cfg, {
      method: 'POST',
      action: 'push_manifest',
      body: chunkBody,
    });
    chunksSent += 1;
  }

  return {
    chunksSent,
    maxChunkBytes,
    itemCount: items.length,
  };
}

export async function pruneManifestsOnCloudHub(cfg, { brand, deliveryMonth, keepFolderCodes }) {
  try {
    const res = await requestHubApi(cfg, {
      method: 'POST',
      action: 'prune_manifests',
      body: { brand, deliveryMonth, keepFolderCodes },
    });
    return { supported: true, ...res };
  } catch (err) {
    if (/failed \(404\)|unknown_action/i.test(String(err?.message || ''))) {
      return { supported: false, prunedCount: 0, prunedFolderCodes: [] };
    }
    throw err;
  }
}

export async function inspectMonthOnCloudHub(cfg, { brand, deliveryMonth }) {
  try {
    const res = await requestHubApi(cfg, {
      method: 'GET',
      action: 'inspect_month',
      query: { brand, month: deliveryMonth },
    });
    return { supported: true, ...res };
  } catch (err) {
    if (/failed \(404\)|unknown_action/i.test(String(err?.message || ''))) {
      return { supported: false };
    }
    throw err;
  }
}

export async function seedOverridesToCloudHub(
  cfg,
  { brand, deliveryMonth, overrides, mode = 'merge', syncStartedAt = '' }
) {
  const body = { brand, deliveryMonth, overrides };
  if (mode === 'replace') {
    body.mode = 'replace';
  }
  if (syncStartedAt) {
    body.syncStartedAt = syncStartedAt;
  }
  return requestHubApi(cfg, {
    method: 'POST',
    action: 'seed_overrides',
    body,
  });
}

export async function pullOverridesFromCloudHub(cfg, { brand, deliveryMonth }) {
  const res = await requestHubApi(cfg, {
    method: 'GET',
    action: 'pull_overrides',
    query: { brand, month: deliveryMonth },
  });
  return res?.overrides && typeof res.overrides === 'object' ? res.overrides : {};
}
