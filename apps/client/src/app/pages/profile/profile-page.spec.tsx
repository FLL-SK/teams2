import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { AppUserContextData } from '../../components/app-user/app-user-provider';
import { createMockApi } from '../../../test/mock-api';
import { renderPage } from '../../../test/render-page';
import { ProfilePage } from './profile-page';

vi.mock('../../components/base-page', () => ({
  BasePage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
// Grommet Layer (portál, animácie) netreba – stačí obsah modálneho okna
vi.mock('../../components/modal', () => ({
  Modal: ({ children }: { children: React.ReactNode }) => <div role="dialog">{children}</div>,
}));

const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

const registration = (id: string, over: object = {}) => ({
  id,
  files: [],
  program: { id: 'p1', name: 'Explore', endDate: inDays(30) },
  ...over,
});

const profile = {
  id: 'u1',
  firstName: 'Jana',
  lastName: 'Nováková',
  username: 'jana@example.com',
  phone: '0905123456',
  gdprAcceptedOn: '2026-01-01T00:00:00Z',
  isAdmin: false,
  isSuperAdmin: false,
  coachingTeams: [{ id: 't1', name: 'Žabky', registrations: [registration('r1')] }],
  managingEvents: [],
  managingPrograms: [],
};

const self: Partial<AppUserContextData> = { isUser: (id) => id === 'u1' };
const admin: Partial<AppUserContextData> = { isAdmin: () => true };
const superAdmin: Partial<AppUserContextData> = { ...admin, isSuperAdmin: () => true };

const renderProfile = async (user: Partial<AppUserContextData>, overrides: object = {}) => {
  let current: object = { ...profile, ...overrides };
  const api = createMockApi({
    getUserProfile: () => ({ getUser: current }),
    getSettings: () => ({ getSettings: { id: 's1' } }),
    updateUser: (v) => {
      current = { ...current, ...(v['input'] as object) };
      return { updateUser: { user: current } };
    },
    setAdmin: (v) => {
      current = { ...current, isAdmin: v['isAdmin'] };
      return { setAdmin: current };
    },
    deleteUser: () => ({ deleteUser: { ...current, deletedOn: inDays(0) } }),
    createTeam: () => ({ createTeam: { team: { id: 't2' } } }),
  });
  const { notify } = renderPage(<ProfilePage />, {
    route: '/profile/:id',
    url: '/profile/u1',
    api,
    user,
  });
  await screen.findByText('Detaily');
  return { api, notify };
};

const button = (name: string) => screen.queryByRole('button', { name });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('ProfilePage – práva', () => {
  it('cudzí profil skryje kontakt, tímy aj akcie', async () => {
    await renderProfile({});
    expect(screen.getByText('Jana')).toBeTruthy();
    expect(screen.queryByText('jana@example.com')).toBeNull();
    expect(screen.queryByText('0905123456')).toBeNull();
    expect(screen.queryByText('Manažované tímy')).toBeNull();
    expect(button('Upraviť profil')).toBeNull();
    expect(button('Deaktivovať profil')).toBeNull();
  });

  it('vlastný profil sa dá upraviť, ale nie deaktivovať', async () => {
    await renderProfile(self);
    expect(screen.getByText('jana@example.com')).toBeTruthy();
    expect(button('Upraviť profil')).toBeTruthy();
    expect(button('Deaktivovať profil')).toBeNull();
    expect(button('Pridaj práva admin')).toBeNull();
  });

  it('práva admina udeľuje iba superadmin', async () => {
    await renderProfile(admin);
    expect(button('Deaktivovať profil')).toBeTruthy();
    expect(button('Pridaj práva admin')).toBeNull();
  });

  it('superadmin udelí práva admina', async () => {
    const { api } = await renderProfile(superAdmin);
    click('Pridaj práva admin');

    await waitFor(() => expect(button('Zruš práva admin')).toBeTruthy());
    expect(api.callsOf('setAdmin')).toEqual([{ id: 'u1', isAdmin: true }]);
  });

  it('deaktivovaný profil sa nedá upraviť, admin ho môže aktivovať', async () => {
    await renderProfile(admin, { deletedOn: inDays(-1) });
    expect(screen.getByText('Profil bol deaktivovaný')).toBeTruthy();
    expect(button('Upraviť profil')).toHaveProperty('disabled', true);
    expect(button('Aktivovať profil')).toBeTruthy();
  });
});

describe('ProfilePage – tímy', () => {
  const ACTIVE = 'Má aktívne registrácie';
  const team = (reg: object) => ({
    coachingTeams: [{ id: 't1', name: 'Žabky', registrations: [registration('r1', reg)] }],
  });

  it.each([
    ['prebiehajúci program', {}, true],
    ['program bez konca', { program: { id: 'p1', endDate: null } }, true],
    ['skončený program', { program: { id: 'p1', endDate: inDays(-1) } }, false],
    ['zrušená registrácia', { canceledOn: inDays(-1) }, false],
    ['budúci turnaj', { event: { id: 'e1', date: inDays(5) } }, true],
    ['odohraný turnaj', { event: { id: 'e1', date: inDays(-1) } }, false],
  ])('%s -> aktívna registrácia: %s', async (_name, reg, active) => {
    await renderProfile(self, team(reg));
    expect(screen.getByText('Žabky')).toBeTruthy();
    expect(!!screen.queryByText(ACTIVE)).toBe(active);
  });

  it('upozorní na súbory na stiahnutie', async () => {
    await renderProfile(self, team({ files: [{ id: 'f1', name: 'x.pdf' }] }));
    expect(screen.getByText('Súbory na stiahnutie')).toBeTruthy();
  });

  it('klik na tím otvorí jeho stránku', async () => {
    await renderProfile(self);
    fireEvent.click(screen.getByText('Žabky'));
    expect((await screen.findByTestId('location')).textContent).toBe('/team/t1');
  });

  it('vytvorí nový tím a obnoví profil', async () => {
    const { api } = await renderProfile(self);
    click('Add Nový'); // „Add“ je názov ikony
    const values = {
      name: 'Myšky',
      orgName: 'ZŠ',
      street: 'Hlavná 1',
      city: 'Košice',
      zip: '04001',
    };
    const dialog = screen.getByRole('dialog');
    for (const [name, value] of Object.entries(values)) {
      const input = dialog.querySelector(`input[name="${name}"]`);
      fireEvent.change(input as HTMLInputElement, { target: { value } });
    }
    click('Vytvoriť');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.callsOf('createTeam')).toEqual([{ input: values }]);
    await waitFor(() => expect(api.callsOf('getUserProfile')).toHaveLength(2));
  });
});

describe('ProfilePage – úprava profilu', () => {
  it('uloží zmenené údaje', async () => {
    const { api } = await renderProfile(self);
    click('Upraviť profil');
    const input = screen.getByRole('dialog').querySelector('input[name="firstName"]');
    fireEvent.change(input as HTMLInputElement, { target: { value: 'Anna' } });
    click('Uložiť');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.callsOf('updateUser')).toMatchObject([
      { id: 'u1', input: { firstName: 'Anna', lastName: 'Nováková' } },
    ]);
    expect(await screen.findByText('Anna')).toBeTruthy();
  });
});
