import { buildSchema as parseSchema, parse } from 'graphql';
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildSchema } from './build-schema';

const contractDir = path.resolve(import.meta.dirname, '../contract');

describe('build-schema', () => {
  // limit 10 s: s importmi medzi súbormi trvalo zostavenie vyše minúty (#329)
  it('zlúči definície a polia zo všetkých súborov v contract/', async () => {
    const schema = parseSchema(await buildSchema());

    const files = globSync('**/*.graphql', { cwd: contractDir });
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const { definitions } = parse(readFileSync(path.join(contractDir, file), 'utf8'));
      for (const def of definitions) {
        if (!('name' in def) || !def.name) continue;
        const type = schema.getType(def.name.value);
        expect(type, `${file}: ${def.name.value}`).toBeDefined();
        if (!('fields' in def) || !type || !('getFields' in type)) continue;
        const fields = Object.keys(type.getFields());
        expect(fields, `${file}: ${def.name.value}`).toEqual(
          expect.arrayContaining(def.fields?.map((f) => f.name.value) ?? []),
        );
      }
    }
  }, 10_000);

  describe('s vlastným adresárom', () => {
    let dir: string;

    beforeEach(() => {
      dir = mkdtempSync(path.join(tmpdir(), 'teams2-schema-'));
    });

    afterEach(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    it('spojí typy, ktoré na seba odkazujú medzi súbormi, a zachová popisy', async () => {
      writeFileSync(path.join(dir, 'a.graphql'), 'type Query { b: B }\n"Popis A"\ntype A { b: B }');
      writeFileSync(path.join(dir, 'b.graphql'), 'type B { a: A }\nextend type Query { a: A }');

      const schema = parseSchema(await buildSchema(dir));

      expect(Object.keys(schema.getQueryType()?.getFields() ?? {}).sort()).toEqual(['a', 'b']);
      expect(schema.getType('A')?.description).toBe('Popis A');
    });

    it('pri neznámom type vyhodí chybu', async () => {
      writeFileSync(path.join(dir, 'a.graphql'), 'type Query { b: Missing }');
      await expect(buildSchema(dir)).rejects.toThrow('Missing');
    });

    it('pri neplatnej schéme vyhodí chybu', async () => {
      writeFileSync(
        path.join(dir, 'a.graphql'),
        'interface Node { id: ID! }\ntype Query implements Node { a: Int }',
      );
      await expect(buildSchema(dir)).rejects.toThrow('Node.id');
    });
  });
});
