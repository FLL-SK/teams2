import { json2Aoa } from './json-to-aoa';

describe('json2Aoa', () => {
  it('prázdny vstup vráti prázdne pole (ani hlavičku)', () => {
    expect(json2Aoa([])).toEqual([]);
    expect(json2Aoa([], [{ id: 'a' }])).toEqual([]);
  });

  it('bez definície polí vypíše všetky polia prvého riadku vrátane vnorených', () => {
    expect(
      json2Aoa([
        { a: 1, b: { c: 'x' } },
        { a: 2, b: { c: 'y' } },
      ]),
    ).toEqual([
      ['a', 'b.c'],
      [1, 'x'],
      [2, 'y'],
    ]);
  });

  it('s definíciou polí použije poradie, label (alebo id) a vlastnú hodnotu', () => {
    expect(
      json2Aoa(
        [{ a: 1, b: { c: 'x' } }],
        [{ id: 'b.c', label: 'Vnorené' }, { id: 'a' }, { id: 'v', value: (r) => r.a * 10 }],
      ),
    ).toEqual([
      ['Vnorené', 'a', 'v'],
      ['x', 1, 10],
    ]);
  });

  it('zachová nulu, prázdny text a dátum; chýbajúcu hodnotu označí ???', () => {
    const d = new Date('2026-05-01T10:00:00Z');
    const row = { zero: 0, empty: '', d, nil: null, yes: true };
    const fields = ['zero', 'empty', 'd', 'nil', 'missing', 'yes'].map((id) => ({ id }));
    expect(json2Aoa([row], fields)[1]).toEqual([0, '', d, '???', '???', 'true']);
  });
});
