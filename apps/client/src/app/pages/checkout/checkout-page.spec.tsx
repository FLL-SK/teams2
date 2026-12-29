import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { AppUserContextData } from '../../components/app-user/app-user-provider';
import { createMockApi } from '../../../test/mock-api';
import { renderPage } from '../../../test/render-page';
import { CheckoutPage } from './checkout-page';

vi.mock('../../components/base-page', () => ({
  BasePage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const user = {
  id: 'u1',
  username: 'jana@example.com',
  firstName: 'Jana',
  lastName: 'Nováková',
  phone: '0905123456',
} as AppUserContextData['user'];

const billTo = { name: 'ZŠ Hlavná', street: 'Hlavná 1', city: 'Košice', zip: '04001' };
const team = { id: 't1', name: 'Žabky', address: billTo, billTo, registrations: [] };
const program = {
  id: 'p1',
  name: 'Explore',
  regCount: 0,
  regTypesAllowed: ['NORMAL'],
  conditions: 'Pravidlá programu',
  invoiceItems: [],
};
const event = {
  id: 'e1',
  name: 'Turnaj Košice',
  programId: 'p1',
  date: null,
  invitedTeamsIds: [],
  registrationsCount: 0,
  program,
  invoiceItems: [],
};

const renderCheckout = (search: string, errors: { code: string }[] | null = null) => {
  const api = createMockApi({
    getTeam: () => ({ getTeam: team }),
    getProgram: () => ({ getProgram: program }),
    getPrograms: () => ({ getPrograms: [program] }),
    getEvent: () => ({ getEvent: event }),
    getEvents: () => ({ getEvents: [event] }),
    updateTeam: () => ({ updateTeam: { team } }),
    createProgramRegistration: () => ({ createProgramRegistration: { errors } }),
    createEventRegistration: () => ({ createEventRegistration: { errors } }),
  });
  const { notify } = renderPage(<CheckoutPage />, {
    route: '/checkout',
    url: `/checkout${search}`,
    api,
    user: { user, isTeamCoach: (id) => id === 't1' },
  });
  return { api, notify };
};

const next = async (stepText: string | RegExp) => {
  await screen.findByText(stepText);
  fireEvent.click(screen.getByRole('button', { name: 'Pokračovať' }));
};

/** Kroky spoločné pre program aj turnaj: adresy, kontrola a súhlas s podmienkami. */
const finishCheckout = async () => {
  await next('Zadajte fakturačnú adresu.');
  await screen.findByText(/Zadajte dodaciu adresu/);
  fireEvent.click(screen.getByLabelText('Použiť fakturačné údaje'));
  await next(/Zadajte dodaciu adresu/);

  await screen.findByText('Skontrolujte zadané údaje.');
  const register = () => screen.getByRole('button', { name: 'Registrovať' });
  expect(register()).toHaveProperty('disabled', true);
  fireEvent.click(screen.getByLabelText('Akceptujem podmienky programu'));
  fireEvent.click(register());
};

describe('CheckoutPage', () => {
  it('zaregistruje tím do programu', async () => {
    const { api, notify } = renderCheckout('?teamId=t1');

    await next(/Začínate registráciu tímu/);
    await next(/Potvrďte vaše kontaktné údaje/);
    fireEvent.click(await screen.findByText('Explore'));
    await next(/Vyberte program/);
    await next('Vyberte typ registrácie:');
    await finishCheckout();

    expect(await screen.findByText(/bola úspešne zaevidovaná/)).toBeTruthy();
    expect(notify.error).not.toHaveBeenCalled();
    expect(api.callsOf('createEventRegistration')).toHaveLength(0);
    expect(api.callsOf('createProgramRegistration')).toMatchObject([
      {
        teamId: 't1',
        programId: 'p1',
        input: {
          type: 'NORMAL',
          billTo: { ...billTo, contactName: 'Jana Nováková', email: 'jana@example.com' },
        },
      },
    ]);
    // server berie dodaciu adresu z tímu – pri „Použiť fakturačné údaje“ sa uloží fakturačná
    expect(api.callsOf('updateTeam')).toMatchObject([
      { id: 't1', input: { billTo } },
      { id: 't1', input: { useBillTo: true, shipTo: billTo } },
    ]);
  });

  it('s programom v adrese zaregistruje tím na vybraný turnaj', async () => {
    const { api } = renderCheckout('?teamId=t1&programId=p1');

    await next(/Začínate registráciu tímu/);
    await next(/Potvrďte vaše kontaktné údaje/);
    fireEvent.click(await screen.findByText('Turnaj Košice'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Pokračovať' })).toHaveProperty('disabled', false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pokračovať' }));
    await finishCheckout();

    expect(await screen.findByText(/bola úspešne zaevidovaná/)).toBeTruthy();
    expect(api.callsOf('createProgramRegistration')).toHaveLength(0);
    expect(api.callsOf('createEventRegistration')).toMatchObject([{ teamId: 't1', eventId: 'e1' }]);
  });

  it('pri porušení pravidla zobrazí chybu a zostane na kontrole údajov', async () => {
    const { notify } = renderCheckout('?teamId=t1', [{ code: 'program_full' }]);

    await next(/Začínate registráciu tímu/);
    await next(/Potvrďte vaše kontaktné údaje/);
    fireEvent.click(await screen.findByText('Explore'));
    await next(/Vyberte program/);
    await next('Vyberte typ registrácie:');
    await finishCheckout();

    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith(
        'Nepodarilo sa registrovať tím.',
        'Program je naplnený.',
      ),
    );
    expect(screen.getByText('Skontrolujte zadané údaje.')).toBeTruthy();
    expect(screen.queryByText(/bola úspešne zaevidovaná/)).toBeNull();
  });

  it('cudzí tím sa registrovať nedá', async () => {
    renderCheckout('?teamId=t2');
    expect(await screen.findByText(/Nemáte oprávnenie na registráciu tímu/)).toBeTruthy();
  });
});
