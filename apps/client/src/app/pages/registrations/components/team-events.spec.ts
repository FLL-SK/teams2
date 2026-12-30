import { formatTeamEvents, getTeamEvents } from './team-events';

describe('registrácie tímov na turnaje (#335)', () => {
  it('vyberie iba tímy s registráciou na turnaj, aj na viac turnajov', () => {
    const events = getTeamEvents([
      { teamId: 't1', eventId: null },
      { teamId: 't1', eventId: 'e1', event: { name: 'Košice' } },
      { teamId: 't1', eventId: 'e2', event: { name: 'Finále' } },
      { teamId: 't2', eventId: null },
    ]);
    expect([...events]).toEqual([['t1', ['Košice', 'Finále']]]);
  });

  it('ráta aj registráciu, ktorej turnaj sa nepodarilo načítať', () => {
    expect(getTeamEvents([{ teamId: 't1', eventId: 'e1', event: null }]).has('t1')).toBe(true);
  });

  it('opíše stav textom', () => {
    expect(formatTeamEvents(['Košice', 'Finále'])).toBe('Registrácia na turnaj: Košice, Finále');
    expect(formatTeamEvents()).toBe('Bez registrácie na turnaj');
  });
});
