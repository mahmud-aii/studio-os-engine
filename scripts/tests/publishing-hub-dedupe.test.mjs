import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCanonicalCloudManifests,
  deduplicateHubManifestItems,
  remapSavedOverrides,
} from '../lib/hub-canonical.mjs';
import { resolveDeliverySpec } from '../lib/delivery-naming.mjs';

test('resolves <=20-char folderCode for visual and motion-batch orders', () => {
  const motionSpec = resolveDeliverySpec('motion', {
    orderId: 'demo-motion-m02-architecture',
    mode: 'motion-batch',
    brand: '_demo',
    deliveryMonth: '2026-12',
    batchCode: 'M02',
    topicSlug: 'arch-system',
    reels: [
      { id: 'demo-r11', code: 'R11', slug: 'grid-one' },
      { id: 'demo-r12', code: 'R12', slug: 'grid-two' },
      { id: 'demo-r13', code: 'R13', slug: 'grid-three' },
    ],
  });
  assert.ok(motionSpec.folderCode.length <= 20, `folderCode too long: ${motionSpec.folderCode}`);
  assert.equal(motionSpec.folderCode, 'M02_R11-13_arch-syst');
  assert.equal(motionSpec.monthRelPath, '02-DELIVERIES/_demo/2026-12');

  const visualSpec = resolveDeliverySpec('visual', {
    orderId: 'demo-visual-v01',
    mode: 'social-batch',
    brand: '_demo',
    deliveryMonth: '2026-12',
    batchCode: 'V01',
    topicSlug: 'design-grid',
    items: [{ id: 'p01-a' }, { id: 'p02-b' }, { id: 'p03-c' }, { id: 'p04-d' }],
  });
  assert.ok(visualSpec.folderCode.length <= 20);
  assert.equal(visualSpec.folderCode, 'V01_P01-04_design-gr');
});

test('deduplicates superseded reel manifests and remaps saved overrides by timestamp', () => {
  const oldManifest = {
    __manifestFile: 'R04_draft.json',
    orderId: 'demo-r04-draft',
    engine: 'motion',
    brand: '_demo',
    division: '',
    divisionPrefix: '',
    category: 'motion-reels',
    batchCode: 'R04',
    folderCode: 'R04_draft',
    updatedAt: '2026-12-20T10:00:00.000Z',
    items: [
      {
        id: 'demo-r04-draft',
        code: 'R04',
        kind: 'motion-reel',
        category: 'motion-reels',
        brand: '_demo',
        division: '',
        folderCode: 'R04_draft',
        title: 'Draft Title',
      },
    ],
  };

  const newManifest = {
    __manifestFile: 'M01_R04_final.json',
    orderId: 'demo-m01-final',
    engine: 'motion',
    brand: '_demo',
    division: '',
    divisionPrefix: '',
    category: 'motion-reels',
    batchCode: 'M01',
    folderCode: 'M01_R04_final',
    updatedAt: '2026-12-26T12:00:00.000Z',
    items: [
      {
        id: 'demo-r04-final',
        code: 'R04',
        kind: 'motion-reel',
        category: 'motion-reels',
        brand: '_demo',
        division: '',
        folderCode: 'M01_R04_final',
        title: 'Final Title',
      },
    ],
  };

  const meta = new Map([
    ['R04_draft.json', { modTime: '2026-12-20T10:00:00.000Z' }],
    ['M01_R04_final.json', { modTime: '2026-12-26T12:00:00.000Z' }],
  ]);

  const deduped = deduplicateHubManifestItems({
    manifests: [oldManifest, newManifest],
    manifestMetaByFile: meta,
  });
  assert.equal(deduped.items.length, 1);
  assert.equal(deduped.items[0].id, 'demo-r04-final');

  const remapped = remapSavedOverrides(
    {
      'demo-r04-draft': {
        scheduled: true,
        updatedAt: '2026-12-25T15:00:00.000Z',
      },
    },
    {
      winningItems: deduped.items,
      supersededIdMap: deduped.supersededIdMap,
    }
  );
  assert.equal(remapped.remappedOverrides['demo-r04-final'].scheduled, true);
  assert.equal('demo-r04-draft' in remapped.remappedOverrides, false);

  const canonical = buildCanonicalCloudManifests({
    brand: '_demo',
    deliveryMonth: '2026-12',
    items: deduped.items,
    batches: deduped.batches,
    sourceManifests: [oldManifest, newManifest],
  });
  assert.deepEqual(canonical.keepFolderCodes, ['M01_R04_final']);
});
