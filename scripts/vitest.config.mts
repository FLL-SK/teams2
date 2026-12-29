import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: import.meta.dirname,
  test: {
    name: 'scripts',
    environment: 'node',
    globals: true,
    include: ['**/*.{spec,test}.ts'],
    reporters: ['default'],
    // inak by @graphql-tools použili inú kópiu `graphql` (CJS) ako testovaný skript (ESM)
    server: { deps: { inline: [/@graphql-tools/] } },
  },
});
