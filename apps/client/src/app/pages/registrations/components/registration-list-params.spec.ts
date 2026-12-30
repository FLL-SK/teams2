import {
  constructRegistrationsSearchParams,
  parseRegistrationsSearchParams,
} from './registration-list-params';

describe('parametre filtra registrácií', () => {
  it('filter tímov bez turnaja prežije prevod do URL a späť (#335)', () => {
    const values = { programId: 'p1', regType: 'prog' as const, noEvent: true };
    const params = constructRegistrationsSearchParams(values);
    expect(params.get('ne')).toBe('true');
    expect(parseRegistrationsSearchParams(params)).toEqual(values);
  });

  it('vypnutý filter sa do URL nezapíše', () => {
    const params = constructRegistrationsSearchParams({ programId: 'p1', noEvent: false });
    expect(params.has('ne')).toBe(false);
  });
});
