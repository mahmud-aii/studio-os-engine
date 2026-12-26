import { execFileSync } from 'node:child_process';
import path from 'node:path';
import {
  REPO_ROOT,
  detectActiveEngines,
  fileExists,
  parseCliArgs,
  validateOrderForEngine,
} from './order-check.mjs';

async function runPreviewForEngine(engine) {
  await validateOrderForEngine(engine);

  const pkgFilter = engine === 'visual' ? '@studio-os/visual-engine' : '@studio-os/motion-engine';
  const previewFile =
    engine === 'visual' ? 'visual-contact-sheet.png' : 'motion-qa-stills.png';
  const previewPath = path.join(REPO_ROOT, '.cache', 'previews', previewFile);

  console.log(`[qa:preview] running ${pkgFilter} preview...`);
  execFileSync('pnpm', ['--filter', pkgFilter, 'run', 'preview'], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
  });

  if (!(await fileExists(previewPath))) {
    throw new Error(`Expected preview file was not created: ${previewPath}`);
  }

  console.log(`[qa:preview] READY FOR VISUAL INSPECTION: ${previewPath}`);
}

async function main() {
  const { args } = parseCliArgs();
  const engines =
    typeof args.engine === 'string' ? [args.engine] : await detectActiveEngines();

  if (engines.length === 0) {
    throw new Error(
      'No active orders found in orders/active/visual/order.json or orders/active/motion/order.json'
    );
  }

  for (const engine of engines) {
    if (engine !== 'visual' && engine !== 'motion') {
      throw new Error(`Unsupported engine "${engine}". Use --engine=visual or --engine=motion.`);
    }
    await runPreviewForEngine(engine);
  }
}

main().catch((err) => {
  console.error(`[qa:preview] error: ${err.message}`);
  process.exit(1);
});
