import { getEventFeeSource } from './event-fees';

describe('getEventFeeSource (#339)', () => {
  it('predvolene je turnaj bez poplatkov', () => {
    expect(getEventFeeSource({})).toBe('none');
    expect(getEventFeeSource({ ownFeesAllowed: null, inheritProgramFees: null })).toBe('none');
  });

  it('poplatky programu preberá, iba ak je to zapnuté', () => {
    expect(getEventFeeSource({ inheritProgramFees: true })).toBe('program');
  });

  it('vlastné poplatky majú prednosť pred poplatkami programu', () => {
    expect(getEventFeeSource({ ownFeesAllowed: true })).toBe('event');
    expect(getEventFeeSource({ ownFeesAllowed: true, inheritProgramFees: true })).toBe('event');
  });
});
