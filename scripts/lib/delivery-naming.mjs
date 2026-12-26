import { loadBrandMetaSync } from './brand-meta.mjs';

export const DIVISION_PREFIXES = {};

export function getDivisionPrefix(brand, division) {
  const map = DIVISION_PREFIXES[brand] || loadBrandMetaSync(brand).divisionPrefixes;
  if (!map || Object.keys(map).length === 0) return '';
  if (!division) return map.group || '';
  return map[division] || map.group || '';
}

export function getCurrentIstanbulMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  return `${year}-${month}`;
}

export function resolveDeliveryMonth(order) {
  const explicit = typeof order?.deliveryMonth === 'string' ? order.deliveryMonth.trim() : '';
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(explicit)) {
    return explicit;
  }
  return getCurrentIstanbulMonth();
}

export function sanitizeSlug(raw, maxLen = 12) {
  let s = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (maxLen > 0 && s.length > maxLen) {
    s = s.slice(0, maxLen).replace(/-+$/g, '');
  }
  return s || 'batch';
}

export function inferBatchCode(engine, order) {
  const explicit = typeof order?.batchCode === 'string' ? order.batchCode.trim().toUpperCase() : '';
  if (explicit) return explicit;

  const orderId = String(order?.orderId || '');
  if (engine === 'motion') {
    if (order?.mode === 'motion-batch' || Array.isArray(order?.reels)) {
      const mMatch = orderId.match(/(?:^|[-_])(m\d{2,3})(?:[-_]|$)/i);
      if (mMatch) return mMatch[1].toUpperCase();
      return 'M01';
    }
    const rMatch = orderId.match(/(?:^|[-_])(r\d{2,3})(?:[-_]|$)/i);
    if (rMatch) return rMatch[1].toUpperCase();
    const reelMatch = orderId.match(/reel(?:[-_][a-z]{2})?[-_](\d{1,3})/i);
    if (reelMatch) return `R${String(Number(reelMatch[1])).padStart(2, '0')}`;
    return 'R01';
  }

  if (order?.mode === 'brand-book') {
    return 'B01';
  }

  const vMatch = orderId.match(/(?:^|[-_])(v\d{2,3})(?:[-_]|$)/i);
  if (vMatch) return vMatch[1].toUpperCase();
  return 'V01';
}

export function inferMotionRangeCode(order) {
  const explicit = typeof order?.rangeCode === 'string' ? order.rangeCode.trim().toUpperCase() : '';
  if (explicit) return explicit;

  const reels = Array.isArray(order?.reels) ? order.reels : [];
  if (reels.length === 0) return null;

  const nums = [];
  for (const r of reels) {
    const m = String(r?.code || r?.id || '').match(/(?:^|[-_])r(\d{2,3})(?:[-_]|$)/i);
    if (m) nums.push(Number(m[1]));
  }
  const pad = (n) => String(n).padStart(2, '0');
  if (nums.length > 0) {
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    return min === max ? `R${pad(min)}` : `R${pad(min)}-${pad(max)}`;
  }
  return reels.length === 1 ? 'R01' : `R01-${pad(reels.length)}`;
}

export function inferRangeCode(order) {
  const explicit = typeof order?.rangeCode === 'string' ? order.rangeCode.trim().toUpperCase() : '';
  if (explicit) return explicit;

  const items = Array.isArray(order?.items) ? order.items : [];
  if (items.length === 0) return 'P01';

  const nums = [];
  let allMatched = true;
  for (const item of items) {
    const m = String(item?.id || '').match(/^p(\d{2})(?:[-_]|$)/i);
    if (!m) {
      allMatched = false;
      break;
    }
    nums.push(Number(m[1]));
  }

  const pad = (n) => String(n).padStart(2, '0');
  if (allMatched && nums.length > 0) {
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    return min === max ? `P${pad(min)}` : `P${pad(min)}-${pad(max)}`;
  }

  return items.length === 1 ? 'P01' : `P01-${pad(items.length)}`;
}

export function inferTopicSlug(engine, order, batchCode) {
  if (typeof order?.topicSlug === 'string' && order.topicSlug.trim()) {
    return sanitizeSlug(order.topicSlug, 12);
  }

  const orderId = String(order?.orderId || '').toLowerCase();
  const batchLower = String(batchCode || '').toLowerCase();

  if (engine === 'motion' && batchLower) {
    const afterBatch = orderId.match(new RegExp(`(?:^|[-_])${batchLower}[-_](.+)$`));
    if (afterBatch && afterBatch[1]) {
      return sanitizeSlug(afterBatch[1], 12);
    }
  }

  const rawStop = [
    order?.brand,
    ...(String(order?.brand || '').split(/[-_]+/)),
    order?.division,
    ...(String(order?.division || '').split(/[-_]+/)),
    order?.locale,
    'consult',
    'consultancy',
    'translation',
    'digital',
    'real-estate',
    'group',
    'ar',
    'tr',
    'en',
    'fa',
    'ps',
    batchLower,
  ];
  const stopWords = new Set(
    rawStop.filter(Boolean).map((w) => String(w).toLowerCase())
  );

  const tokens = orderId
    .split(/[-_]+/)
    .filter(Boolean)
    .filter((tok) => !stopWords.has(tok) && !/^[vrm]\d{2,3}$/.test(tok));

  return sanitizeSlug(tokens.join('-'), 12);
}

export function resolveCategory(engine, order) {
  if (engine === 'motion') return 'motion-reels';
  if (order?.mode === 'brand-book') return 'brand-identity';
  return 'social-posts';
}

export function resolveDeliverySpec(engine, order) {
  const deliveryMonth = resolveDeliveryMonth(order);
  const category = resolveCategory(engine, order);
  const divisionPrefix = getDivisionPrefix(order.brand, order.division);
  const batchCode = inferBatchCode(engine, order);
  const isMotionBatch =
    engine === 'motion' &&
    (order?.mode === 'motion-batch' || Array.isArray(order?.reels) || Boolean(order?.rangeCode));
  const rangeCode =
    engine === 'visual' && order?.mode !== 'brand-book'
      ? inferRangeCode(order)
      : isMotionBatch
        ? inferMotionRangeCode(order)
        : null;
  const rawSlug = inferTopicSlug(engine, order, batchCode);

  let folderCode = '';
  let topicSlug = rawSlug;
  const divPart = divisionPrefix ? `${divisionPrefix}_` : '';

  if (engine === 'visual' && order?.mode !== 'brand-book') {
    const prefix = `${divPart}${batchCode}_${rangeCode}_`;
    const maxSlug = Math.max(4, 20 - prefix.length);
    topicSlug = sanitizeSlug(rawSlug, maxSlug);
    folderCode = `${prefix}${topicSlug}`;
  } else if (isMotionBatch && rangeCode) {
    const prefix = `${divPart}${batchCode}_${rangeCode}_`;
    const maxSlug = Math.max(4, 20 - prefix.length);
    topicSlug = sanitizeSlug(rawSlug, maxSlug);
    folderCode = `${prefix}${topicSlug}`;
  } else if (engine === 'motion') {
    const prefix = `${divPart}${batchCode}_`;
    const maxSlug = Math.max(4, Math.min(12, 20 - prefix.length));
    topicSlug = sanitizeSlug(rawSlug, maxSlug);
    folderCode = `${prefix}${topicSlug}`;
  } else {
    const prefix = `${divPart}${batchCode}_`;
    const maxSlug = Math.max(4, Math.min(10, 20 - prefix.length));
    topicSlug = sanitizeSlug(rawSlug, maxSlug);
    folderCode = `${prefix}${topicSlug}`;
  }

  const monthRelPath = `02-DELIVERIES/${order.brand}/${deliveryMonth}`;
  const batchRelPath = `${monthRelPath}/${category}/${folderCode}`;

  return {
    deliveryMonth,
    category,
    divisionPrefix,
    batchCode,
    rangeCode,
    topicSlug,
    folderCode,
    monthRelPath,
    batchRelPath,
  };
}

export function compactItemSlug(itemId, maxLen = 18) {
  const stripped = String(itemId || '')
    .toLowerCase()
    .replace(/^p\d{2}[-_]/i, '');
  const fillers = new Set(['and', 'the', 'for', 'of', 'in', 'on']);
  const tokens = stripped.split(/[-_]+/).filter((t) => t && !fillers.has(t));

  const kept = [];
  for (const tok of tokens) {
    const candidate = kept.length === 0 ? tok : `${kept.join('-')}-${tok}`;
    if (candidate.length <= maxLen) {
      kept.push(tok);
    } else {
      break;
    }
  }

  while (kept.length > 1 && kept[kept.length - 1] === 'vs') {
    kept.pop();
  }

  if (kept.length === 0) {
    return sanitizeSlug(stripped, maxLen);
  }
  return kept.join('-');
}

export function resolveItemPostCode(itemId, index) {
  const m = String(itemId || '').match(/^p(\d{2})(?:[-_]|$)/i);
  if (m) return `P${m[1]}`;
  return `P${String(index + 1).padStart(2, '0')}`;
}

export function formatVisualFileName({ postCode, slideIndex = null, divPrefix = '', itemId }) {
  const divSeg = divPrefix ? `_${divPrefix}` : '';
  const slug = compactItemSlug(itemId, 18);
  if (slideIndex !== null && slideIndex !== undefined) {
    const sCode = `S${String(slideIndex).padStart(2, '0')}`;
    return `${postCode}-${sCode}${divSeg}_${slug}.png`;
  }
  return `${postCode}${divSeg}_${slug}.png`;
}

export function formatMotionFileNames({ batchCode, divPrefix = '', topicSlug, maxSlugLen = 12 }) {
  const divSeg = divPrefix ? `_${divPrefix}` : '';
  const base = `${batchCode}${divSeg}_${sanitizeSlug(topicSlug, maxSlugLen)}`;
  return {
    videoFileName: `${base}.mp4`,
    coverFileName: `${base}_cover.png`,
  };
}

const KNOWN_DIVISION_PREFIX_SET = new Set(
  Object.values(DIVISION_PREFIXES).flatMap((m) => Object.values(m))
);

const DIVISION_ALIAS_TO_PREFIX = new Map(
  Object.values(DIVISION_PREFIXES).flatMap((m) =>
    Object.entries(m).flatMap(([div, pref]) => [
      [div.toLowerCase(), pref],
      [pref.toLowerCase(), pref],
    ])
  )
);
DIVISION_ALIAS_TO_PREFIX.set('consult', 'CN');
DIVISION_ALIAS_TO_PREFIX.set('translate', 'TR');
DIVISION_ALIAS_TO_PREFIX.set('estate', 'RE');

export const SUPERSEDED_DIR_NAME = '_superseded-tests';

export function isIgnoredDeliveryName(name) {
  const clean = String(name || '').trim();
  if (!clean) return true;
  if (clean === SUPERSEDED_DIR_NAME || clean === '_archive') return true;
  return clean.startsWith('_') || clean.startsWith('.');
}

export function normalizeDivisionKey({ brand = '', division = '', divisionPrefix = '', hint = '' } = {}) {
  const pref = String(divisionPrefix || '').trim().toUpperCase();
  if (pref) return pref;

  if (brand && division) {
    const mapped = getDivisionPrefix(brand, division);
    if (mapped) return mapped;
  }

  const divLower = String(division || '').trim().toLowerCase();
  if (divLower) {
    if (DIVISION_ALIAS_TO_PREFIX.has(divLower)) {
      return DIVISION_ALIAS_TO_PREFIX.get(divLower);
    }
    return divLower.toUpperCase();
  }

  const hintStr = String(hint || '').trim();
  if (hintStr) {
    const leadingMatch = hintStr.match(/^([A-Za-z]{2})[-_]/);
    if (leadingMatch && KNOWN_DIVISION_PREFIX_SET.has(leadingMatch[1].toUpperCase())) {
      return leadingMatch[1].toUpperCase();
    }
    const tokenMatch = hintStr.match(/(?:^|[-_/\s])(cn|tr|wb|re|gr|consult|consultancy|translation|digital|real-estate)(?=$|[-_./\s])/i);
    if (tokenMatch) {
      const mapped = DIVISION_ALIAS_TO_PREFIX.get(tokenMatch[1].toLowerCase());
      if (mapped) return mapped;
    }
  }

  return 'DEFAULT';
}

export function normalizeCanonicalMediaKind({ kind = '', category = '', code = '' } = {}) {
  const k = String(kind || '').trim().toLowerCase();
  const c = String(category || '').trim().toLowerCase();
  const cd = String(code || '').trim().toUpperCase();
  if (k === 'motion-reel' || c === 'motion-reels' || /^R\d{1,3}$/.test(cd)) {
    return 'reel';
  }
  if (k === 'brand-book' || c === 'brand-identity') {
    return 'brand-book';
  }
  if (k === 'single' || k === 'carousel' || c === 'social-posts' || /^P\d{1,3}$/.test(cd)) {
    return 'post';
  }
  return '';
}

function padCanonicalNum(num) {
  return String(num).padStart(2, '0');
}

export function extractCanonicalCode(raw, { preferredKind = '' } = {}) {
  const text = String(raw || '').trim();
  if (!text) return null;

  const pref = String(preferredKind || '').trim().toLowerCase();
  const wantReelFirst = pref === 'reel' || pref === 'motion-reel' || pref === 'motion-reels';
  const wantPostFirst =
    pref === 'post' || pref === 'social-posts' || pref === 'single' || pref === 'carousel';

  const tryPost = () => {
    const m = text.match(/(?:^|[-_/\s])p(\d{1,3})(?=$|[-_./\s])/i);
    if (!m) return null;
    const num = Number(m[1]);
    if (!Number.isFinite(num) || num <= 0 || num > 999) return null;
    return { mediaKind: 'post', canonicalCode: `P${padCanonicalNum(num)}`, number: num };
  };

  const tryReel = () => {
    const rMatch = text.match(/(?:^|[-_/\s])r(\d{1,3})(?=$|[-_./\s])/i);
    if (rMatch) {
      const num = Number(rMatch[1]);
      if (Number.isFinite(num) && num > 0 && num <= 999) {
        return { mediaKind: 'reel', canonicalCode: `R${padCanonicalNum(num)}`, number: num };
      }
    }
    const reelWord = text.match(/(?:^|[-_/\s])reel(?:[-_][a-z]{2})?[-_](\d{1,3})(?=$|[-_./\s])/i);
    if (reelWord) {
      const num = Number(reelWord[1]);
      if (Number.isFinite(num) && num > 0 && num <= 999) {
        return { mediaKind: 'reel', canonicalCode: `R${padCanonicalNum(num)}`, number: num };
      }
    }
    return null;
  };

  if (wantReelFirst) return tryReel() || tryPost();
  if (wantPostFirst) return tryPost() || tryReel();
  return tryPost() || tryReel();
}

export function extractCanonicalCodesFromName(name, { category = '' } = {}) {
  const text = String(name || '').trim();
  if (!text || isIgnoredDeliveryName(text)) return [];

  const preferredKind = normalizeCanonicalMediaKind({ category });
  const results = new Map();

  // Range pattern e.g. P01-04, P01-10, P02-P31
  const rangeRe = /(?:^|[-_/\s])p(\d{1,3})[-_]p?(\d{1,3})(?=$|[-_./\s])/gi;
  let rm;
  while ((rm = rangeRe.exec(text)) !== null) {
    const a = Number(rm[1]);
    const b = Number(rm[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b >= a && b - a <= 200) {
      for (let n = a; n <= b; n++) {
        const code = `P${padCanonicalNum(n)}`;
        results.set(`post::${code}`, { mediaKind: 'post', canonicalCode: code, number: n });
      }
    }
  }

  // Motion range pattern e.g. R11-13, R11-R13
  const reelRangeRe = /(?:^|[-_/\s])r(\d{1,3})[-_]r?(\d{1,3})(?=$|[-_./\s])/gi;
  let rrm;
  while ((rrm = reelRangeRe.exec(text)) !== null) {
    const a = Number(rrm[1]);
    const b = Number(rrm[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b >= a && b - a <= 200) {
      for (let n = a; n <= b; n++) {
        const code = `R${padCanonicalNum(n)}`;
        results.set(`reel::${code}`, { mediaKind: 'reel', canonicalCode: code, number: n });
      }
    }
  }

  if (results.size === 0) {
    const single = extractCanonicalCode(text, { preferredKind });
    if (single) {
      results.set(`${single.mediaKind}::${single.canonicalCode}`, single);
    }
  }

  return Array.from(results.values());
}

export function resolveCanonicalItemKey(item = {}, manifest = {}) {
  const preferredKind = normalizeCanonicalMediaKind({
    kind: item.kind,
    category: item.category || manifest.category,
    code: item.code,
  });

  const candidates = [
    item.code,
    item.id,
    item.fileName,
    item.slides?.[0]?.fileName,
    item.videoFileName,
    item.localRelPath,
    item.videoLocalRelPath,
    manifest.batchCode,
    manifest.folderCode,
    manifest.orderId,
  ];

  let parsed = null;
  for (const c of candidates) {
    if (!c) continue;
    parsed = extractCanonicalCode(c, { preferredKind });
    if (parsed) break;
  }

  const divisionKey = normalizeDivisionKey({
    brand: item.brand || manifest.brand || '',
    division: item.division || manifest.division || '',
    divisionPrefix: item.divisionPrefix || manifest.divisionPrefix || '',
    hint: item.folderCode || manifest.folderCode || item.id || manifest.orderId || '',
  });

  if (!parsed) {
    const fallbackKind = preferredKind || 'other';
    const fallbackCode = String(item.code || item.id || 'UNKNOWN').trim().toUpperCase();
    return {
      divisionKey,
      mediaKind: fallbackKind,
      canonicalCode: fallbackCode,
      number: Number.MAX_SAFE_INTEGER,
      key: `${divisionKey}::${fallbackKind}::${fallbackCode}`,
    };
  }

  return {
    divisionKey,
    mediaKind: parsed.mediaKind,
    canonicalCode: parsed.canonicalCode,
    number: parsed.number,
    key: `${divisionKey}::${parsed.mediaKind}::${parsed.canonicalCode}`,
  };
}

export function isCleanPostBatchCode(batchCode) {
  return /^V\d{2,3}$/i.test(String(batchCode || '').trim());
}

export function isCleanMotionBatchCode(batchCode) {
  return /^M\d{2,3}$/i.test(String(batchCode || '').trim());
}

export function normalizeCanonicalBatchBadge({
  mediaKind,
  canonicalCode,
  canonicalNumber,
  rawBatchCode = '',
  rawFolderCode = '',
  divisionPrefix = '',
  cleanBatchLookup = null,
  defaultPostsPerBatch = 4,
}) {
  const cleanDiv = String(divisionPrefix || '').trim().toUpperCase();
  const divPart = cleanDiv ? `${cleanDiv}_` : '';
  const rawBatch = String(rawBatchCode || '').trim().toUpperCase();

  if (mediaKind === 'reel') {
    if (isCleanMotionBatchCode(rawBatch)) {
      return {
        batchCode: rawBatch,
        folderCode: rawFolderCode || `${divPart}${rawBatch}`,
        normalized: false,
      };
    }
    const reelCode = /^R\d{2,3}$/i.test(canonicalCode)
      ? canonicalCode.toUpperCase()
      : rawBatch || 'R01';
    return {
      batchCode: reelCode,
      folderCode: rawFolderCode || `${divPart}${reelCode}`,
      normalized: reelCode !== rawBatch,
    };
  }

  if (mediaKind !== 'post') {
    return {
      batchCode: rawBatch || 'B01',
      folderCode: rawFolderCode || `${divPart}${rawBatch || 'B01'}`,
      normalized: false,
    };
  }

  if (isCleanPostBatchCode(rawBatch)) {
    return {
      batchCode: rawBatch,
      folderCode: rawFolderCode || `${divPart}${rawBatch}`,
      normalized: false,
    };
  }

  if (
    cleanBatchLookup &&
    Number.isFinite(canonicalNumber) &&
    canonicalNumber > 0 &&
    canonicalNumber < Number.MAX_SAFE_INTEGER
  ) {
    const existing = cleanBatchLookup.get(canonicalNumber);
    if (existing) {
      return {
        batchCode: existing.batchCode,
        folderCode: existing.folderCode,
        normalized: true,
      };
    }
  }

  if (Number.isFinite(canonicalNumber) && canonicalNumber > 0 && canonicalNumber < Number.MAX_SAFE_INTEGER) {
    const vIdx = Math.floor((canonicalNumber - 1) / defaultPostsPerBatch) + 1;
    const vCode = `V${padCanonicalNum(vIdx)}`;
    return {
      batchCode: vCode,
      folderCode: `${divPart}${vCode}`,
      normalized: true,
    };
  }

  return {
    batchCode: rawBatch || 'V01',
    folderCode: rawFolderCode || `${divPart}${rawBatch || 'V01'}`,
    normalized: false,
  };
}

