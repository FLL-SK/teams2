import React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AppUserContextData } from '../../components/app-user/app-user-provider';
import { exportEventFoodOrders } from '../../utils/export-event-food-orders';
import { createMockApi } from '../../../test/mock-api';
import { renderPage } from '../../../test/render-page';
import { EventPage } from './event-page';

vi.mock('../../components/base-page', () => ({
  BasePage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
// Grommet Layer (portál, animácie) netreba – stačí obsah modálneho okna
vi.mock('../../components/modal', () => ({
  Modal: (p: { title?: string; show?: boolean; children: React.ReactNode }) =>
    p.show === false ? null : (
      <div role="dialog" aria-label={p.title}>
        {p.children}
      </div>
    ),
}));
vi.mock('./components/panel-details', () => ({ PanelEventDetails: () => null }));
vi.mock('./components/panel-event-fees', () => ({ PanelEventFees: () => null }));
vi.mock('../../utils/export-event-food-orders', () => ({ exportEventFoodOrders: vi.fn() }));

const teams = [
  { id: 't1', name: 'Žabky' },
  { id: 't2', name: 'Myšky' },
];
const pizza = { id: 'f1', n: 'Pizza', up: 4.5 };
const address = { name: 'ZŠ Hlavná', street: 'Hlavná 1', city: 'Košice', zip: '04001' };

const registration = (id: string, quantity: number) => ({
  id,
  teamId: id,
  name: `Tím ${id}`,
  address,
  girlCount: 1,
  boyCount: 2,
  coachCount: 1,
  coaches: [],
  foodOrder: {
    id: `o-${id}`,
    items: [{ id: `i-${id}`, productId: 'f1', name: 'Pizza', quantity }],
  },
});

const renderEvent = async (
  overrides: object = {},
  user: Partial<AppUserContextData> = { isAdmin: () => true },
) => {
  // stav na „serveri“ – mutácie ho menia a vracajú, ako skutočné API
  let event = {
    id: 'e1',
    name: 'Turnaj Košice',
    programId: 'p1',
    program: { id: 'p1', name: 'Explore' },
    invitationOnly: true,
    invitedTeamsIds: ['t1'],
    foodOrderEnabled: false,
    foodTypes: [pizza],
    managers: [],
    ...overrides,
  };
  const current = () => ({
    ...event,
    invitedTeams: teams.filter((t) => event.invitedTeamsIds.includes(t.id)),
  });
  const update = (changes: Partial<typeof event>) => {
    event = { ...event, ...changes };
    return current();
  };

  const api = createMockApi({
    getEvent: () => ({ getEvent: current() }),
    getRegisteredTeams: () => ({
      getRegisteredTeams: [registration('r1', 2), registration('r2', 3)],
    }),
    getProgramRegistrations: () => ({
      getProgramRegistrations: teams.map((team, i) => ({
        id: `pr${i}`,
        teamId: team.id,
        teamNo: `${i + 1}`,
        team: { ...team, tags: [], coaches: [] },
      })),
    }),
    inviteTeamToEvent: (v) => ({
      inviteTeamToEvent: update({
        invitedTeamsIds: [...event.invitedTeamsIds, v['teamId'] as string],
      }),
    }),
    uninviteTeamFromEvent: (v) => ({
      uninviteTeamFromEvent: update({
        invitedTeamsIds: event.invitedTeamsIds.filter((id) => id !== v['teamId']),
      }),
    }),
    toggleEventFoodOrderEnabled: (v) => ({
      toggleEventFoodOrderEnabled: update({ foodOrderEnabled: v['enable'] as boolean }),
    }),
    addEventFoodType: () => ({
      addEventFoodType: update({
        foodTypes: [...event.foodTypes, { id: 'f2', n: 'Guláš', up: 6 }],
      }),
    }),
    issueEventFoodInvoices: () => ({
      issueEventFoodInvoices: [
        { registration: { id: 'r1', teamNo: '1' } },
        { registration: { id: 'r2', teamNo: '2' }, errors: [{ code: 'x', message: 'Zlyhalo' }] },
      ],
    }),
  });
  const { notify } = renderPage(<EventPage />, {
    route: '/event/:id',
    url: '/event/e1',
    api,
    user,
  });
  await screen.findByText('Stravovanie');
  return { api, notify };
};

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('EventPage – pozvánky', () => {
  it('pozvaný tím sa presunie z ponuky medzi pozvané (#294)', async () => {
    const { api } = await renderEvent();
    expect(screen.getByText(/Počet pozvaných tímov 1/)).toBeTruthy();

    click('Manažovať pozvánky');
    const invited = screen.getByRole('dialog', { name: 'Pozvané tímy' });
    expect(within(invited).getByText('Žabky')).toBeTruthy();

    click('Pozvať tím');
    // už pozvaný tím v ponuke nie je
    expect(await screen.findByRole('button', { name: '(2) Myšky' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '(1) Žabky' })).toBeNull();
    click('(2) Myšky');

    expect(await screen.findByText(/Počet pozvaných tímov 2/)).toBeTruthy();
    expect(api.callsOf('inviteTeamToEvent')).toEqual([{ eventId: 'e1', teamId: 't2' }]);
    expect(within(invited).getByText('Myšky')).toBeTruthy();
  });

  it('pozvánku je možné zrušiť', async () => {
    const { api } = await renderEvent();
    click('Manažovať pozvánky');
    const invited = screen.getByRole('dialog', { name: 'Pozvané tímy' });
    // prvé tlačidlo je krížik pri jedinom pozvanom tíme
    fireEvent.click(within(invited).getAllByRole('button')[0]);

    expect(await screen.findByText(/zatiaľ neboli pozvané žiadne tímy/)).toBeTruthy();
    expect(api.callsOf('uninviteTeamFromEvent')).toEqual([{ eventId: 'e1', teamId: 't1' }]);
  });

  it('bežný používateľ pozvánky nespravuje', async () => {
    await renderEvent({}, {});
    expect(screen.queryByRole('button', { name: 'Manažovať pozvánky' })).toBeNull();
  });

  it('turnaj bez pozvánok ich nezobrazuje ani nenačítava registrácie programu', async () => {
    const { api } = await renderEvent({ invitationOnly: false });
    expect(screen.queryByText(/len na pozvánky/)).toBeNull();
    expect(api.callsOf('getProgramRegistrations')).toHaveLength(0);
  });
});

describe('EventPage – objednávky jedla', () => {
  it('spočíta objednané množstvo zo všetkých tímov', async () => {
    await renderEvent();
    expect(screen.getByText('Pizza')).toBeTruthy();
    expect(await screen.findByText('5')).toBeTruthy();
  });

  it('zapne objednávanie', async () => {
    const { api, notify } = await renderEvent();
    fireEvent.click(screen.getByRole('checkbox'));

    await waitFor(() =>
      expect(notify.info).toHaveBeenCalledWith('Objednávanie stravovania bolo zapnuté.'),
    );
    expect(api.callsOf('toggleEventFoodOrderEnabled')).toEqual([{ eventId: 'e1', enable: true }]);
    expect(screen.getByRole('checkbox')).toHaveProperty('checked', true);
  });

  it('pridá druh jedla', async () => {
    const { notify } = await renderEvent();
    click('Pridať položku');

    expect(await screen.findByText('Guláš')).toBeTruthy();
    expect(notify.info).toHaveBeenCalledWith('Typ stravovania bol pridaný.');
  });

  it('po vystavení faktúr ohlási počet vystavených aj chyby', async () => {
    const { notify } = await renderEvent();
    click('Vystaviť faktúry za stravovanie');

    await waitFor(() =>
      expect(notify.info).toHaveBeenCalledWith(
        'Vystavené faktúry za stravovanie pre 1 tímov. Chyby: 1',
      ),
    );
    expect(notify.error).toHaveBeenCalledWith(
      'Nepodarilo sa vystavit fakturu pre tim 2.',
      'Zlyhalo',
    );
  });

  it('exportuje objednávky registrovaných tímov', async () => {
    await renderEvent();
    await screen.findByText(/Tím r2/);
    click('Export objednávok stravovania');

    expect(exportEventFoodOrders).toHaveBeenCalledWith('Turnaj Košice', [
      expect.objectContaining({ name: 'Tím r1', childrenCount: 3 }),
      expect.objectContaining({ name: 'Tím r2', childrenCount: 3 }),
    ]);
  });

  it('bežný používateľ vidí ponuku, ale nie ovládanie', async () => {
    await renderEvent({}, {});
    expect(screen.getByText('Pizza')).toBeTruthy();
    expect(screen.queryByText('Množstvo')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pridať položku' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Vystaviť faktúry za stravovanie' })).toBeNull();
  });
});
