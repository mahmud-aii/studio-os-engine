import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const EMPTY_META = Object.freeze({
  divisionPrefixes: {},
  contact: {},
  complianceRules: [],
});

export function resolveBrandsRoot() {
  const override = process.env.STUDIO_BRANDS_DIR?.trim();
  return override ? path.resolve(REPO_ROOT, override) : path.join(REPO_ROOT, 'brands');
}

export function loadBrandMetaSync(brand) {
  const slug = String(brand || '').trim();
  if (!slug || slug.includes('..') || slug.includes('/')) {
    return EMPTY_META;
  }
  const metaPath = path.join(resolveBrandsRoot(), slug, 'brand-meta.json');
  if (!existsSync(metaPath)) {
    return EMPTY_META;
  }
  try {
    const parsed = JSON.parse(readFileSync(metaPath, 'utf8'));
    return {
      divisionPrefixes:
        parsed?.divisionPrefixes && typeof parsed.divisionPrefixes === 'object'
          ? parsed.divisionPrefixes
          : {},
      contact:
        parsed?.contact && typeof parsed.contact === 'object' ? parsed.contact : {},
      complianceRules: Array.isArray(parsed?.complianceRules)
        ? parsed.complianceRules
        : [],
    };
  } catch {
    return EMPTY_META;
  }
}
