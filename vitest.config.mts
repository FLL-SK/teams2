import { defineConfig } from 'vitest/config';

// Spoločná konfigurácia Vitestu – každý projekt má vlastný vitest.config.mts (resp. vite.config.mts).
// Spustenie jedného projektu: `pnpm test --project server`
export default defineConfig({
  test: {
    projects: ['apps/server', 'apps/client', 'libs/*/vitest.config.mts', 'scripts'],
    // Pokrytie: `pnpm test:coverage` (#300) – zatiaľ bez limitov. `include` zahrnie aj súbory,
    // ktoré žiadny test nenačíta.
    coverage: {
      provider: 'v8',
      reportsDirectory: 'coverage',
      reporter: ['text-summary', 'html', 'lcov', 'json-summary'],
      include: ['apps/{server,client}/src/**/*.{ts,tsx}', 'libs/*/src/**/*.{ts,tsx}'],
      exclude: ['**/_generated/**', '**/*.spec.{ts,tsx}', '**/*.d.ts', 'apps/*/src/test/**'],
    },
  },
});
