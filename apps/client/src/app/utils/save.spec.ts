import type { MockInstance } from 'vitest';
import * as XLSX from 'xlsx';
import { saveCsv } from './save-csv';
import { saveXlsx } from './save-xlsx';

vi.mock('xlsx', async (importOriginal) => ({
  ...(await importOriginal<typeof XLSX>()),
  writeFile: vi.fn(),
}));

describe('saveCsv', () => {
  let click: MockInstance<HTMLAnchorElement['click']>;

  beforeEach(() => {
    click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  // odkaz, na ktorý sa kliklo
  const link = () => click.mock.contexts[0] as HTMLAnchorElement;

  // obsah súboru tak, ako ho dostane prehliadač – časť za # do dát nepatrí
  const savedContent = () => {
    const url = new URL(link().href);
    return decodeURIComponent(url.pathname.replace(/^text\/csv;charset=utf-8,/, ''));
  };

  it('stiahne súbor s daným názvom a obsahom', () => {
    saveCsv(
      [
        ['Tím', 'Počet'],
        ['Žabky', 5],
      ],
      'timy.csv',
    );
    expect(link().download).toBe('timy.csv');
    expect(savedContent()).toBe('Tím,Počet\nŽabky,5');
  });

  it('escapuje čiarky, úvodzovky a zalomenie riadku (#300)', () => {
    saveCsv([['A, B', 'tím "X"', 'r1\nr2', 'bez zmeny']], 'x.csv');
    expect(savedContent()).toBe('"A, B","tím ""X""","r1\nr2",bez zmeny');
  });

  it('znaky # a % v údajoch súbor neodrežú ani nepoškodia (#300)', () => {
    saveCsv([['Tím #1', '100%'], ['druhý riadok']], 'x.csv');
    expect(savedContent()).toBe('Tím #1,100%\ndruhý riadok');
  });
});

describe('saveXlsx', () => {
  it('zapíše hárok s údajmi do súboru s daným názvom', () => {
    saveXlsx(
      [
        ['Tím', 'Počet'],
        ['Žabky', 5],
      ],
      'timy.xlsx',
    );

    const [wb, filename] = vi.mocked(XLSX.writeFile).mock.calls[0];
    expect(filename).toBe('timy.xlsx');
    expect(XLSX.utils.sheet_to_json(wb.Sheets['Sheet1'], { header: 1 })).toEqual([
      ['Tím', 'Počet'],
      ['Žabky', 5],
    ]);
  });
});
