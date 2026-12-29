import { fullAddress, fullAddressNoName } from './format-address';
import { formatContact } from './format-contact';
import { formatFullName } from './format-fullname';
import { formatPhone } from './format-phone';
import { formatTeamSize } from './format-teamsize';

const address = { name: 'ZŠ Hlavná', street: 'Hlavná 1', city: 'Košice', zip: '04001' };

describe('formátovanie adresy', () => {
  it('s názvom aj bez názvu', () => {
    expect(fullAddress(address)).toBe('ZŠ Hlavná, Hlavná 1, Košice 04001');
    expect(fullAddressNoName(address)).toBe('Hlavná 1, Košice 04001');
  });

  it.each([null, undefined])('chýbajúca adresa (%s) vráti undefined', (a) => {
    expect(fullAddress(a)).toBeUndefined();
    expect(fullAddressNoName(a)).toBeUndefined();
  });
});

describe('formatContact', () => {
  it('spojí meno, telefón a email', () => {
    expect(formatContact({ contactName: 'Jana', phone: '0900', email: 'j@example.com' })).toBe(
      'Jana, 0900, j@example.com',
    );
  });

  it('chýbajúce údaje nahradí prázdnym textom', () => {
    expect(formatContact({ contactName: 'Jana' })).toBe('Jana, , ');
  });
});

describe('formatPhone', () => {
  it.each([
    ['0905 123 456', '+421905123456'],
    ['0905/123-456', '+421905123456'],
    ['421905123456', '+421905123456'],
    ['+421 905 123 456', '+421905123456'],
    ['00421905123456', '+421905123456'],
    // #300 – zahraničné číslo strácalo +
    ['+420 601 123 456', '+420601123456'],
    [' +420601123456', '+420601123456'],
    ['00420601123456', '+420601123456'],
  ])('%s -> %s', (input, expected) => {
    expect(formatPhone(input)).toBe(expected);
  });

  it.each([null, undefined, '', '+', 'nemám'])('bez čísla (%s) vráti prázdny text', (input) => {
    expect(formatPhone(input)).toBe('');
  });
});

it('formatTeamSize: deti/tréneri', () => {
  expect(formatTeamSize({ girlCount: 3, boyCount: 4, coachCount: 2 })).toBe('7/2');
});

it('formatFullName: meno a priezvisko', () => {
  expect(formatFullName('Jana', 'Nováková')).toBe('Jana Nováková');
});
