import { readFileSync } from 'node:fs';
import path from 'node:path';

// Logy servera v Grafana Cloud (#299)
describe('docker-compose.yaml – logy', () => {
  const compose = readFileSync(path.join(import.meta.dirname, '../docker-compose.yaml'), 'utf8');
  const service = (name: string) =>
    new RegExp(`^ {2}${name}:\\n((?: {4}.*\\n|\\n)+)`, 'm').exec(compose)?.[1] ?? '';
  const alloyConfig = /^ {4}content: \|\n((?: {6}.*\n|\n)+)/m.exec(compose)?.[1] ?? '';

  it('server loguje JSON a má štítok, podľa ktorého ho Alloy nájde', () => {
    expect(service('server')).toContain('- LOG_FORMAT=json');
    const label = /filter \{[^}]*values = \["([^"]+)"\]/.exec(alloyConfig)?.[1];
    expect(label).toBeTruthy();
    expect(service('server')).toContain(`- ${label}`);
    // URL v logoch nginx môžu obsahovať tokeny
    expect(service('client')).not.toContain(label);
  });

  it('Alloy dostane všetky premenné, ktoré konfigurácia číta', () => {
    const used = [...alloyConfig.matchAll(/sys\.env\("(\w+)"\)/g)].map((m) => m[1]);
    expect(used).toHaveLength(4);
    for (const name of used) {
      expect(service('alloy')).toMatch(new RegExp(`- ${name}=\\$\\{\\w+\\}`));
    }
  });

  it('obraz Alloy má pevnú verziu a konfigurácia neobsahuje znak dolára', () => {
    expect(service('alloy')).toMatch(/image: grafana\/alloy:v\d+\.\d+\.\d+$/m);
    // Compose by ho nahradil premennou
    expect(alloyConfig).not.toContain('$');
  });
});
