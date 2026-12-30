import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { createMockApi } from '../../../test/mock-api';
import { renderPage } from '../../../test/render-page';
import { RegistrationsPage } from './registrations-page';

vi.mock('../../components/base-page', () => ({
  BasePage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
// virtualizovaný zoznam v jsdom nemá rozmery – vykreslia sa všetky riadky
vi.mock('../../components/list/base-list', () => ({
  BaseList: (p: {
    actionPanel: React.ReactNode;
    rowCount: number;
    rowGetter: (index: number) => unknown;
    renderRow: (data: unknown) => React.ReactNode;
  }) => (
    <div>
      {p.actionPanel}
      {Array.from({ length: p.rowCount }, (_, i) => (
        <div key={i} data-testid="row">
          {p.renderRow(p.rowGetter(i))}
        </div>
      ))}
    </div>
  ),
}));
vi.mock('./components/registration-list-filter', () => ({ default: () => null }));

const TOGGLE = 'Iba tímy bez registrácie na turnaj';

const registration = (id: string, teamId: string, name: string, event?: string) => ({
  id,
  teamId,
  programId: 'p1',
  eventId: event ? `e-${event}` : null,
  event: event ? { id: `e-${event}`, name: event } : null,
  program: { id: 'p1', name: 'Challenge' },
  team: {
    id: teamId,
    name,
    address: { name: 'ZŠ', street: 'Hlavná 1', city: 'Košice', zip: '04001' },
    tags: [],
    coaches: [],
  },
  girlCount: 1,
  boyCount: 1,
  coachCount: 1,
  type: 'NORMAL',
});

const renderRegistrations = async (regType: 'prog' | 'event') => {
  const api = createMockApi({
    getProgram: () => ({ getProgram: { id: 'p1', name: 'Challenge' } }),
    getProgramRegistrations: () => ({
      getProgramRegistrations: [
        registration('r1', 't1', 'Myšky'),
        registration('r2', 't2', 'Žabky'),
        registration('r3', 't3', 'Líšky'),
        registration('r4', 't1', 'Myšky', 'Turnaj Košice'),
      ],
    }),
  });
  renderPage(<RegistrationsPage />, {
    route: '/registrations',
    url: `/registrations?p=p1&rt=${regType}`,
    api,
    user: { isAdmin: () => true },
  });
  await screen.findByRole('link', { name: /^Myšky/ });
};

const teams = () =>
  screen.queryAllByTestId('row').map((r) => r.querySelector('a span')?.textContent);

describe('RegistrationsPage – registrácia na turnaj (#335)', () => {
  beforeEach(() => localStorage.clear());

  it('pri tíme ukáže, či má registráciu na turnaj', async () => {
    await renderRegistrations('prog');
    expect(teams()).toEqual(['Líšky', 'Myšky', 'Žabky']);
    expect(screen.getAllByLabelText('Registrácia na turnaj: Turnaj Košice')).toHaveLength(1);
    expect(screen.getAllByLabelText('Bez registrácie na turnaj')).toHaveLength(2);
  });

  it('prepínač zobrazí iba tímy bez turnaja, zapamätá sa a dá sa vypnúť', async () => {
    await renderRegistrations('prog');
    fireEvent.click(screen.getByRole('button', { name: TOGGLE }));
    await waitFor(() => expect(teams()).toEqual(['Líšky', 'Žabky']));
    expect(screen.getByRole('button', { name: TOGGLE }).getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('registrations-filter')).toContain('ne=true');

    fireEvent.click(screen.getByRole('button', { name: TOGGLE }));
    await waitFor(() => expect(teams()).toEqual(['Líšky', 'Myšky', 'Žabky']));
  });

  it('prepínač platí hneď aj pri vyplnenom hľadaní', async () => {
    await renderRegistrations('prog');
    const input = screen.getByPlaceholderText('Hľadať názov tímu/mesto');
    fireEvent.change(input, { target: { value: 'šky' } });
    expect(teams()).toHaveLength(3); // hľadá sa až po odoslaní
    fireEvent.submit(input);
    await waitFor(() => expect(teams()).toEqual(['Líšky', 'Myšky']));

    fireEvent.click(screen.getByRole('button', { name: TOGGLE }));
    await waitFor(() => expect(teams()).toEqual(['Líšky']));

    fireEvent.click(screen.getByRole('button', { name: 'Zrušiť hľadanie' }));
    await waitFor(() => expect(teams()).toEqual(['Líšky', 'Žabky']));
  });

  it('pri registráciách na turnaj sa stav ani prepínač nezobrazí', async () => {
    await renderRegistrations('event');
    expect(teams()).toEqual(['Myšky']);
    expect(screen.queryByRole('button', { name: TOGGLE })).toBeNull();
    expect(screen.queryByLabelText(/egistráci. na turnaj/)).toBeNull();
  });
});
