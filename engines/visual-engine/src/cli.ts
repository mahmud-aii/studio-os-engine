import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchRetinaBrowser } from './browser.js';
import { renderBrandBook } from './templates/brand-book.js';
import { buildVisualContactSheet } from './templates/contact-sheet.js';
import { renderSocialBatch } from './templates/social.js';
import {
  resolveBrandContext,
  type BrandBookOrder,
  type BrandTokens,
  type RenderedSlideCapture,
  type VisualOrder,
} from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

async function readOptionalFile(target: string): Promise<string> {
  try {
    return await readFile(target, 'utf8');
  } catch {
    return '';
  }
}

async function main() {
  const previewOnly = process.argv.includes('--preview-only');
  const activeDir = path.join(REPO_ROOT, 'orders', 'active', 'visual');
  const orderPath = path.join(activeDir, 'order.json');

  const orderRaw = await readFile(orderPath, 'utf8');
  const order = JSON.parse(orderRaw) as VisualOrder;

  const brandDir = path.join(REPO_ROOT, 'brands', order.brand);
  const tokensRaw = await readFile(path.join(brandDir, 'tokens.json'), 'utf8');
  const tokens = JSON.parse(tokensRaw) as BrandTokens;
  const artDirectionMd = await readOptionalFile(path.join(brandDir, 'art-direction.md'));
  const overridesCss = await readOptionalFile(path.join(activeDir, 'overrides.css'));

  const brand = resolveBrandContext(tokens, order.locale, order.division);

  const previewsDir = path.join(REPO_ROOT, '.cache', 'previews');
  await mkdir(previewsDir, { recursive: true });
  const contactSheetPath = path.join(previewsDir, 'visual-contact-sheet.png');

  const outDir = path.join(REPO_ROOT, 'out', 'visual', order.orderId);
  if (!previewOnly) {
    await mkdir(outDir, { recursive: true });
  }

  const browser = await launchRetinaBrowser();
  try {
    const captures: RenderedSlideCapture[] = [];

    if (order.mode === 'social-batch') {
      const socialCaptures = await renderSocialBatch({
        browser,
        repoRoot: REPO_ROOT,
        order,
        brand,
        overridesCss,
      });
      captures.push(...socialCaptures);

      if (!previewOnly) {
        for (const cap of socialCaptures) {
          await writeFile(path.join(outDir, cap.filename), cap.buffer);
        }
        for (const captionFile of ['captions.md', 'caption.txt']) {
          const captionContent = await readOptionalFile(path.join(activeDir, captionFile));
          if (captionContent.trim()) {
            await writeFile(path.join(outDir, captionFile), captionContent, 'utf8');
          }
        }
      }

      const bookItems = order.items.filter((it) => it.kind === 'brand-book');
      for (const bookItem of bookItems) {
        let itemTokens = tokens;
        if (bookItem.brand && bookItem.brand !== order.brand) {
          const itemTokensRaw = await readFile(
            path.join(REPO_ROOT, 'brands', bookItem.brand, 'tokens.json'),
            'utf8'
          );
          itemTokens = JSON.parse(itemTokensRaw) as BrandTokens;
        }
        const itemBrand =
          bookItem.brand || bookItem.locale || bookItem.division
            ? resolveBrandContext(
                itemTokens,
                bookItem.locale ?? (bookItem.brand ? itemTokens.defaultLocale : order.locale),
                bookItem.brand ? bookItem.division : (bookItem.division ?? order.division)
              )
            : brand;

        const bookOrder: BrandBookOrder = {
          orderId: order.orderId,
          brand: order.brand,
          division: bookItem.division ?? order.division,
          locale: bookItem.locale ?? order.locale,
          mode: 'brand-book',
          themeVariant: bookItem.themeVariant,
          title: bookItem.title,
          subtitle: bookItem.subtitle,
          version: bookItem.version,
          sections: bookItem.sections,
        };

        const { pdfBuffer, captures: bookCaptures } = await renderBrandBook({
          browser,
          repoRoot: REPO_ROOT,
          order: bookOrder,
          brand: itemBrand,
          artDirectionMd,
          overridesCss,
          startIndex: captures.length + 1,
        });
        captures.push(...bookCaptures);

        if (!previewOnly) {
          await writeFile(path.join(outDir, `${bookItem.id}.pdf`), pdfBuffer);
          await writeFile(path.join(outDir, `${bookItem.id}-cover.png`), bookCaptures[0].buffer);
        }
      }
    } else {
      const { pdfBuffer, captures: bookCaptures } = await renderBrandBook({
        browser,
        repoRoot: REPO_ROOT,
        order,
        brand,
        artDirectionMd,
        overridesCss,
      });
      captures.push(...bookCaptures);
      if (!previewOnly) {
        await writeFile(path.join(outDir, 'brand-book.pdf'), pdfBuffer);
        await writeFile(path.join(outDir, 'brand-book-cover.png'), bookCaptures[0].buffer);
      }
    }

    const sheetBuf = await buildVisualContactSheet({
      browser,
      orderId: order.orderId,
      mode: order.mode,
      brand,
      captures,
    });
    await writeFile(contactSheetPath, sheetBuf);

    console.log(`[visual-engine] contact-sheet=${contactSheetPath}`);
    console.log(
      `[visual-engine] rendered=${captures.length} mode=${order.mode} previewOnly=${previewOnly}`
    );
    if (!previewOnly) {
      console.log(`[visual-engine] output-dir=${outDir}`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(`[visual-engine] error: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
  process.exit(1);
});
