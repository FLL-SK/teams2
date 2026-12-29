import { fireEvent, render, screen } from '@testing-library/react';
import { Grommet, ResponsiveContext } from 'grommet';
import { MemoryRouter, useLocation } from 'react-router';
import { ProgramListFragmentFragment } from '../../../_generated/graphql';
import { ProgramsList } from './programs-list';

const program = {
  id: 'p1',
  name: 'Challenge',
  group: 'FLL',
  startDate: '2026-09-01T00:00:00.000Z',
  endDate: '2027-06-30T00:00:00.000Z',
  maxTeams: 40,
  regCount: 12,
  regUnconfirmed: 3,
  regNotInvoiced: 0,
  regUnpaid: 2,
  regNotShipped: 0,
  regSetCount: 5,
  teamsInvolved: 14,
} as ProgramListFragmentFragment;

const Location = () => {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{pathname + search}</div>;
};

const renderAt = (size: string) =>
  render(
    <Grommet>
      <ResponsiveContext.Provider value={size}>
        <MemoryRouter initialEntries={['/programs']}>
          <ProgramsList programs={[program]} />
          <Location />
        </MemoryRouter>
      </ResponsiveContext.Provider>
    </Grommet>,
  );
const location = () => screen.getByTestId('location').textContent;

describe('ProgramsList', () => {
  it('na telefóne pomenuje nevybavené registrácie textom a nulové vynechá (#265)', () => {
    renderAt('small');
    expect(screen.getByText('1. 9. 2026 – 30. 6. 2027')).toBeTruthy();
    expect(screen.getByText('Tímy/sety: 14/5')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Registrácie: 12/40' })).toBeTruthy();
    expect(screen.queryByText(/nefakturované|neodoslané/)).toBeNull();
  });

  it('na telefóne tlačidlo otvorí vyfiltrované registrácie, nie detail programu', () => {
    renderAt('small');
    fireEvent.click(screen.getByRole('button', { name: '2 nezaplatené' }));
    expect(location()).toMatch(/^\/registrations\?/);
    expect(location()).toContain('p=p1');
    expect(location()).toContain('np=true');
    expect(location()).not.toContain('nc=true');
  });

  it.each(['small', 'medium'])('ťuknutie na program otvorí jeho detail (%s)', (size) => {
    renderAt(size);
    fireEvent.click(screen.getByText('Challenge'));
    expect(location()).toBe('/program/p1');
  });
});
