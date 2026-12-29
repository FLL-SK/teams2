// Typová kontrola všetkých projektov (náhrada za Nx cieľ `typecheck`).
// Použitie: node scripts/typecheck.mjs [filter]   napr. `node scripts/typecheck.mjs client`
import { globSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import { filterStrictErrors } from './strict-errors.mjs';

const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');

const filter = process.argv[2];
const configs = [
  ...globSync('{apps,libs}/*/tsconfig.{app,lib,spec,strict}.json'),
  ...globSync('apps/client-e2e/tsconfig.json'),
]
  .sort()
  .filter((c) => !filter || c.includes(filter));

/** kontrola iba súborov vymenovaných v `tsconfig.strict.json`, nie ich importov (#296) */
function checkStrict(config) {
  const { config: json, error } = ts.readConfigFile(config, ts.sys.readFile);
  if (error) {
    console.error(ts.flattenDiagnosticMessageText(error.messageText, '\n'));
    return false;
  }
  const { fileNames } = ts.parseJsonConfigFileContent(json, ts.sys, path.dirname(config));
  const files = fileNames.map((f) => path.relative('.', f).replaceAll(path.sep, '/'));
  const res = spawnSync(process.execPath, [tsc, '--noEmit', '--pretty', 'false', '-p', config], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const errors = filterStrictErrors(res.stdout ?? '', files);
  if (errors.length > 0) console.error(errors.join('\n'));
  if (res.error || res.stderr) console.error(res.error ?? res.stderr);
  // 0 = bez chýb, 1 a 2 = chyby typov (vyhodnotené vyššie), iné = tsc spadlo
  return files.length > 0 && errors.length === 0 && !res.error && [0, 1, 2].includes(res.status);
}

let failed = 0;
for (const config of configs) {
  console.log(`> tsc --noEmit -p ${config}`);
  if (config.endsWith('tsconfig.strict.json')) {
    if (!checkStrict(config)) failed++;
    continue;
  }
  const res = spawnSync(process.execPath, [tsc, '--noEmit', '-p', config], { stdio: 'inherit' });
  if (res.status !== 0) failed++;
}

if (failed) {
  console.error(`Typová kontrola zlyhala v ${failed} z ${configs.length} konfigurácií.`);
  process.exit(1);
}
console.log(`Typová kontrola OK (${configs.length} konfigurácií).`);
