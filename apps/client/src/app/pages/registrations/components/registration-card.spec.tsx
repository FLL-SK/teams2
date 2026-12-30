import { cleanup, render, screen } from '@testing-library/react';
import { Grommet } from 'grommet';
import { MemoryRouter } from 'react-router';
import { RegistrationListFragmentFragment } from '../../../_generated/graphql';
import { RegistrationCard, registrationCardHeight } from './registration-card';
import { TeamEvents } from './team-events';

const registration = (overrides: object = {}) =>
  ({
    id: 'r1',
    teamId: 't1',
    team: {
      id: 't1',
      name: 'Žabky',
      address: { name: 'ZŠ Hlavná', street: 'Hlavná 1', city: 'Košice', zip: '04001' },
      tags: [],
    },
    program: { id: 'p1', name: 'Challenge', maxTeamSize: 10 },
    girlCount: 3,
    boyCount: 4,
    coachCount: 2,
    impactedTeamCount: 1,
    setCount: 2,
    ...overrides,
  }) as unknown as RegistrationListFragmentFragment;

const renderCard = (data: RegistrationListFragmentFragment, teamEvents?: TeamEvents) =>
  render(
    <Grommet>
      <MemoryRouter>
        <RegistrationCard data={data} teamEvents={teamEvents} />
      </MemoryRouter>
    </Grommet>,
  );

describe('RegistrationCard (#265)', () => {
  it('ukáže tím, turnaj a počty a odkazuje na registráciu', () => {
    renderCard(registration({ event: { id: 'e1', name: 'Turnaj Košice' }, shipmentGroup: '7' }));
    expect(screen.getByRole('link', { name: 'Žabky' }).getAttribute('href')).toBe(
      '/registration/r1',
    );
    expect(screen.getByText('Turnaj Košice')).toBeTruthy();
    expect(screen.getByText('Členovia: 7/2')).toBeTruthy();
    expect(screen.getByText(/Tímy\/sety: 1\/2 · Zásielka č\. 7/)).toBeTruthy();
  });

  it('stav je opísaný textom, nielen farbou ikony', () => {
    const date = '2026-12-01T00:00:00.000Z';
    renderCard(registration({ confirmedOn: date, invoiceIssuedOn: date }));
    for (const name of [
      'Registrácia potvrdená',
      'Faktúra vystavená',
      'Faktúra nezaplatená',
      'Zásielka neodoslaná',
      'Veľkosť tímu nepotvrdená',
      'Stravovanie neobjednané',
    ]) {
      expect(screen.getByRole('img', { name })).toBeTruthy();
    }
  });

  it('ukáže registráciu na turnaj, iba ak pozná turnaje tímov (#335)', () => {
    renderCard(registration(), new Map([['t1', ['Turnaj Košice']]]));
    expect(screen.getByRole('img', { name: 'Registrácia na turnaj: Turnaj Košice' })).toBeTruthy();
    cleanup();

    renderCard(registration(), new Map());
    expect(screen.getByRole('img', { name: 'Bez registrácie na turnaj' })).toBeTruthy();
    cleanup();

    renderCard(registration());
    expect(screen.queryByText('Turnaj')).toBeNull();
  });

  it('výška karty ráta s turnajom a štítkami', () => {
    const base = registrationCardHeight(registration());
    const withEvent = registrationCardHeight(registration({ event: { id: 'e1', name: 'T' } }));
    const withTags = registrationCardHeight(
      registration({ team: { ...registration().team, tags: [{ id: 'x', label: 'Škola' }] } }),
    );
    expect(withEvent).toBeGreaterThan(base);
    expect(withTags).toBeGreaterThan(base);
  });
});
