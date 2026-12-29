import { filterStrictErrors } from './strict-errors.mjs';

describe('filterStrictErrors (#296)', () => {
  const model = "models/a.ts(1,2): error TS2322: Type 'null'.\n  Pokračovanie A.";
  const other = "utils/b.ts(3,4): error TS2322: Type 'null'.\n  Pokračovanie B.";

  it('ponechá iba chyby v striktných súboroch aj s pokračovacími riadkami', () => {
    expect(filterStrictErrors(`${other}\n${model}\n${other}\n`, ['models/a.ts'])).toEqual([model]);
  });

  it('chybu bez súboru (konfigurácia) nezahodí', () => {
    const config = "error TS18003: No inputs were found in config file 'x'.";
    expect(filterStrictErrors(`${config}\n${other}`, ['models/a.ts'])).toEqual([config]);
  });

  it('prázdny výstup je bez chýb', () => {
    expect(filterStrictErrors('', ['models/a.ts'])).toEqual([]);
  });
});
