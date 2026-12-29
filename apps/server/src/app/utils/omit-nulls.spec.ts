import { omitNulls } from './omit-nulls';

describe('omitNulls (#296)', () => {
  it('vynechá null iba v povinných poliach', () => {
    const input: { name?: string | null; conditions?: string | null } = {
      name: null,
      conditions: null,
    };
    expect(omitNulls(input, 'name')).toEqual({ conditions: null });
    expect(input).toEqual({ name: null, conditions: null }); // vstup sa nemení
  });

  it('ostatné hodnoty zachová, aj prázdne a nulové', () => {
    expect(omitNulls({ name: '', count: 0, on: false }, 'name', 'count', 'on')).toEqual({
      name: '',
      count: 0,
      on: false,
    });
  });
});
