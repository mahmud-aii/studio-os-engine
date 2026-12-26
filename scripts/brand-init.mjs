import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO_ROOT, createAjv, fileExists, parseCliArgs, readJson } from './order-check.mjs';

async function main() {
  const { args } = parseCliArgs();
  const id = typeof args.id === 'string' ? args.id.trim() : '';
  const name = typeof args.name === 'string' ? args.name.trim() : '';

  if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
    throw new Error('Provide a valid lowercase slug via --id=<slug> (e.g. --id=nova-studio)');
  }
  if (!name) {
    throw new Error('Provide a brand display name via --name="<Name>"');
  }

  const templateDir = path.join(REPO_ROOT, 'brands', '_demo');
  const targetDir = path.join(REPO_ROOT, 'brands', id);
  if (await fileExists(targetDir)) {
    throw new Error(`Brand "${id}" already exists at ${targetDir}`);
  }

  await mkdir(targetDir, { recursive: true });
  await cp(templateDir, targetDir, { recursive: true });

  const tokensPath = path.join(targetDir, 'tokens.json');
  const tokens = await readJson(tokensPath);
  tokens.brandId = id;
  tokens.displayName = name;
  for (const loc of Object.keys(tokens.glossary)) {
    tokens.glossary[loc].officialName = name;
  }

  const ajv = createAjv();
  const schema = await readJson(path.join(REPO_ROOT, 'schemas', 'brand-tokens.schema.json'));
  const validate = ajv.compile(schema);
  if (!validate(tokens)) {
    throw new Error(`Generated tokens invalid: ${ajv.errorsText(validate.errors)}`);
  }

  await writeFile(tokensPath, JSON.stringify(tokens, null, 2) + '\n', 'utf8');

  const artPath = path.join(targetDir, 'art-direction.md');
  const artRaw = await readFile(artPath, 'utf8');
  const updatedArt = artRaw.replace(/^# .+$/m, `# ${name} Art Direction`);
  await writeFile(artPath, updatedArt, 'utf8');

  console.log(`[brand:init] scaffolded brands/${id}/ (${name})`);
}

main().catch((err) => {
  console.error(`[brand:init] error: ${err.message}`);
  process.exit(1);
});
