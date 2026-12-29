import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('workflow build+deploy', () => {
  const workflow = readFileSync(
    path.join(import.meta.dirname, '../.github/workflows/build+deploy.yaml'),
    'utf8',
  );

  // súbežné nasadenia sa pobijú o názov kontajnera a tag latest (#312)
  it('nasadenia bežia po jednom a rozbehnuté sa neprerušujú', () => {
    // sekcia na úrovni celého workflow (bez odsadenia), aby platila aj pre job build
    const section = /^concurrency:\n((?: {2}.*\n)+)/m.exec(workflow)?.[1];

    expect(section).toMatch(/^ {2}group: deploy-production$/m);
    expect(section).toMatch(/^ {2}cancel-in-progress: false$/m);
  });
});
