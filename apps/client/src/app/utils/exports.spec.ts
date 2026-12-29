import { exportEventFoodOrders } from './export-event-food-orders';
import { exportRegistrations } from './export-registrations';
import { exportRegistrationsForEventHub } from './export-registrations-event-hub';
import { exportRegistrationsForShipping } from './export-registrations-for-shipping';
import { ArrayOfArraysOfAny } from './def-aoa';
import { saveCsv } from './save-csv';
import { saveXlsx } from './save-xlsx';

vi.mock('./save-csv', () => ({ saveCsv: vi.fn() }));
vi.mock('./save-xlsx', () => ({ saveXlsx: vi.fn() }));

const address = { name: 'ZŠ Hlavná', street: 'Hlavná 1', city: 'Košice', zip: '04001' };

/** Riadok exportu ako objekt { názov stĺpca: hodnota }. */
const rowOf = (aoa: ArrayOfArraysOfAny, row = 1) =>
  Object.fromEntries(aoa[0].map((label, i) => [label, aoa[row][i]]));

const lastXlsx = () => {
  const [aoa, filename] = vi.mocked(saveXlsx).mock.lastCall ?? [[], ''];
  return { aoa, filename };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: new Date('2026-05-01T10:00:00Z') });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('exportRegistrations', () => {
  it('vyplní údaje tímu, dátumy a trénerov', () => {
    exportRegistrations('FLL', [
      {
        name: 'Žabky',
        eventName: 'Košice',
        type: 'NORMAL',
        registeredOn: '2026-01-02T00:00:00Z',
        confirmedOn: null,
        childrenCount: 7,
        coachCount: 1,
        address,
        coach1: { name: 'Jana Nováková', email: 'jana@example.com', phone: '0905' },
      },
    ]);

    const { aoa, filename } = lastXlsx();
    expect(filename).toBe('registrovane timy (FLL) 2026-05-01.xlsx');
    expect(rowOf(aoa)).toMatchObject({
      Tím: 'Žabky',
      Turnaj: 'Košice',
      Registrovaný: new Date('2026-01-02T00:00:00Z'),
      'Reg. potvrdená': '',
      'Počet detí': 7,
      'Zriaďovateľ-mesto': 'Košice',
      'Tréner1-email': 'jana@example.com',
      'Tréner2-email': '???',
    });
  });
});

describe('exportRegistrationsForShipping', () => {
  const registration = {
    createdOn: '2026-01-02T00:00:00Z',
    paidOn: '2026-01-05T00:00:00Z',
    type: 'CLASS_PACK',
    setCount: 3,
    shipmentGroup: 'A1',
    team: { name: 'Žabky' },
    event: { name: 'Košice' },
    shipTo: { ...address, contactName: 'Jana', phone: '0905', email: 'jana@example.com' },
  };

  it('vyplní všetky stĺpce vrátane dodacej skupiny (#300)', () => {
    exportRegistrationsForShipping('FLL', [registration]);

    const { aoa, filename } = lastXlsx();
    expect(filename).toBe('registracie-pre-zasielanie (FLL) 2026-05-01.xlsx');
    expect(rowOf(aoa)).toEqual({
      Tím: 'Žabky',
      Turnaj: 'Košice',
      Typ: 'CLASS_PACK',
      'Počet setov': 3,
      Registrovaný: new Date('2026-01-02T00:00:00Z'),
      'Reg. potvrdená': '',
      Fakturované: '',
      Zaplatené: new Date('2026-01-05T00:00:00Z'),
      'Dodacia skupina': 'A1',
      'Adresa-názov': 'ZŠ Hlavná',
      'Adresa-mesto': 'Košice',
      'Adresa-ulica': 'Hlavná 1',
      'Adresa-PSČ': '04001',
      'Kontakt-meno': 'Jana',
      'Kontakt-telefon': '0905',
      'Kontakt-email': 'jana@example.com',
    });
  });
});

describe('exportRegistrationsForEventHub', () => {
  it('uloží CSV so stĺpcami, ktoré očakáva EventHub', () => {
    exportRegistrationsForEventHub('FLL Košice', [
      {
        email: 'jana@example.com',
        firstName: 'Jana',
        lastName: 'Nováková',
        phone: '+421905',
        teamName: 'Žabky',
        teamNo: '42',
        teamCountry: 'Slovakia',
        teamRegion: 'Slovakia',
      },
    ]);

    expect(saveCsv).toHaveBeenCalledWith(
      [
        [
          'CoachEmail',
          'CoachFirstName',
          'CoachLastName',
          'CoachPhone',
          'TeamName',
          'TeamNumber',
          'TeamCountry',
          'TeamRegion',
        ],
        ['jana@example.com', 'Jana', 'Nováková', '+421905', 'Žabky', '42', 'Slovakia', 'Slovakia'],
      ],
      'eventhub timy (FLL Košice) 2026-05-01.csv',
    );
  });
});

describe('exportEventFoodOrders', () => {
  const item = (name: string, quantity: number) => ({ productId: name, name, quantity });

  it('každý druh jedla má vlastný stĺpec (podľa abecedy), tím bez objednávky zostane prázdny', () => {
    exportEventFoodOrders('Košice', [
      {
        name: 'Žabky',
        address,
        eventName: 'Košice',
        foodOrder: {
          createdOn: '2026-04-01T00:00:00Z',
          updatedOn: '2026-04-02T00:00:00Z',
          note: 'bez lepku',
          items: [item('Rezeň', 5)],
        },
      },
      {
        name: 'Myšky',
        address,
        eventName: 'Košice',
        foodOrder: { createdOn: '2026-04-01T00:00:00Z', items: [item('Guláš', 2)] },
      },
      { name: 'Bez jedla', address, eventName: 'Košice', foodOrder: null },
    ]);

    const { aoa, filename } = lastXlsx();
    expect(filename).toBe('Objednavky stravovania (Košice) 2026-05-01.xlsx');
    expect(aoa[0].slice(5)).toEqual(['Objednané dňa', 'Guláš', 'Rezeň', 'Poznámka']);
    expect(aoa[1].slice(5)).toEqual([new Date('2026-04-02T00:00:00Z'), '', 5, 'bez lepku']);
    expect(aoa[2].slice(5)).toEqual([new Date('2026-04-01T00:00:00Z'), 2, '', '']);
    expect(aoa[3]).toEqual(['Bez jedla', 'ZŠ Hlavná', 'Košice', 'Hlavná 1', '04001']);
  });
});
