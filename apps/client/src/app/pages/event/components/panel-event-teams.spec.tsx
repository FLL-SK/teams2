import { render, screen } from '@testing-library/react';
import { Grommet, ResponsiveContext } from 'grommet';
import { MemoryRouter } from 'react-router';
import { EventFragmentFragment, RegisteredTeamFragmentFragment } from '../../../_generated/graphql';
import { PanelEventTeams } from './panel-event-teams';

vi.mock('../../../components/app-user/use-app-user', () => ({
  useAppUser: () => ({
    isAdmin: () => false,
    isEventManager: () => false,
    isProgramManager: () => false,
  }),
}));

const event = { id: 'e1', name: 'Turnaj', programId: 'p1' } as EventFragmentFragment;
const registration = {
  id: 'r1',
  teamNo: '12',
  name: 'Žabky',
  address: { name: 'ZŠ Hlavná', street: 'Hlavná 1', city: 'Košice', zip: '04001' },
  girlCount: 1,
  boyCount: 2,
  coachCount: 1,
  coaches: [],
  foodOrder: { id: 'o1', invoicedOn: '2026-12-01T00:00:00.000Z', items: [] },
} as unknown as RegisteredTeamFragmentFragment;

const renderAt = (size: string, canEdit: boolean) =>
  render(
    <Grommet>
      <ResponsiveContext.Provider value={size}>
        <MemoryRouter>
          <PanelEventTeams event={event} registrations={[registration]} canEdit={canEdit} />
        </MemoryRouter>
      </ResponsiveContext.Provider>
    </Grommet>,
  );

describe('PanelEventTeams', () => {
  it('na telefóne vypíše počet členov a objednávku jedla textom (#265)', () => {
    renderAt('small', true);
    expect(screen.getByText('Počet členov: 3/1 ?')).toBeTruthy();
    expect(screen.getByText('Objednané jedlo (fakturované)')).toBeTruthy();
  });

  it('na telefóne bez práva úprav počet členov ani jedlo neukáže', () => {
    renderAt('small', false);
    expect(screen.getByText('(12) Žabky')).toBeTruthy();
    expect(screen.queryByText(/Počet členov/)).toBeNull();
    expect(screen.queryByText(/Objednané jedlo/)).toBeNull();
  });

  it('na počítači ostáva počet členov v stĺpci', () => {
    renderAt('medium', true);
    expect(screen.getByText('3/1 ?')).toBeTruthy();
    expect(screen.queryByText(/Objednané jedlo/)).toBeNull();
  });
});
