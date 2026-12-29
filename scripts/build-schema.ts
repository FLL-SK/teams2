// Zlúči GraphQL schému z contract/**/*.graphql do dist/schema.graphql.
// Súbory sa načítajú všetky naraz, preto sa medzi sebou neimportujú: riešenie importov
// (`# import … from`) trvalo pri kruhových závislostiach vyše minúty (#329).
// Použitie: tsx --tsconfig tsconfig.base.json scripts/build-schema.ts
import { GraphQLFileLoader } from '@graphql-tools/graphql-file-loader';
import { loadSchema } from '@graphql-tools/load';
import { printSchemaWithDirectives } from '@graphql-tools/utils';
import { assertValidSchema } from 'graphql';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(scriptPath), '..');

/** Zlúči všetky *.graphql súbory z adresára a vráti SDL; neplatná schéma vyhodí chybu. */
export async function buildSchema(contractDir = path.join(root, 'contract')): Promise<string> {
  const schema = await loadSchema('**/*.graphql', {
    cwd: contractDir,
    loaders: [new GraphQLFileLoader()],
    skipGraphQLImport: true,
  });
  assertValidSchema(schema);
  return printSchemaWithDirectives(schema, { assumeValid: false, commentDescriptions: true });
}

async function main() {
  console.log('Building GraphQL schema...');
  const target = path.join(root, 'dist/schema.graphql');
  const sdl = await buildSchema();
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, sdl);
  console.log('GraphQL schema built successfully!');
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  main().catch((e) => {
    console.error('Error while building GraphQL schema', e);
    process.exitCode = 1;
  });
}
