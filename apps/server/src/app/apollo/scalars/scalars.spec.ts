import { ObjectId } from 'mongodb';
import { scalarResolver as dateTime } from './datetime.scalar';
import { scalarResolver as id } from './id.scalar';

describe('skaláry (#296)', () => {
  it('DateTime', () => {
    const iso = '2024-05-01T10:00:00.000Z';
    expect(dateTime.serialize(new Date(iso))).toBe(iso);
    expect(dateTime.serialize(null)).toBeNull();
    expect(dateTime.parseValue(iso)).toEqual(new Date(iso));
    expect(dateTime.parseValue(null)).toBeNull();
    expect(() => dateTime.parseValue('zajtra')).toThrow('Wrong DateTime format.');
  });

  it('ID', () => {
    const hex = '65f000000000000000000001';
    expect(id.serialize(new ObjectId(hex))).toBe(hex);
    expect(id.parseValue(hex)).toEqual(new ObjectId(hex));
    expect(id.parseValue(null)).toBeNull();
    expect(() => id.parseValue('abc')).toThrow('Wrong ID format.');
  });
});
