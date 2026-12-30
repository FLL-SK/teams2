import React from 'react';
import { cleanup, screen } from '@testing-library/react';
import { createMockApi } from '../../test/mock-api';
import { renderPage } from '../../test/render-page';
import { AppUserContextData } from '../components/app-user/app-user-provider';
import { RegistrationsPage } from './registrations/registrations-page';
import { TeamListPage } from './team-list/team-list-page';
import { UserListPage } from './user-list/user-list-page';

vi.mock('../components/base-page', () => ({
  BasePage: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <main aria-label={title}>{children}</main>
  ),
}));

const appUser = (managingPrograms: { id: string }[] = []) =>
  ({ id: 'u1', managingPrograms }) as AppUserContextData['user'];

const renderList = async (page: React.ReactNode, user: Partial<AppUserContextData>) => {
  const api = createMockApi({
    getTeams: () => ({ getTeams: [] }),
    getUsers: () => ({ getUsers: [] }),
    getTags: () => ({ getTags: [] }),
    getProgram: () => ({ getProgram: { id: 'p1', name: 'Challenge' } }),
    getPrograms: () => ({ getPrograms: [] }),
    getProgramRegistrations: () => ({ getProgramRegistrations: [] }),
  });
  renderPage(page, { route: '/list', url: '/list?p=p1&rt=prog', api, user });
  await screen.findAllByRole('main');
};

const denied = () => screen.queryByText(/^Nemáte oprávnenie/);

describe.each([
  ['registrácie', RegistrationsPage],
  ['tímy', TeamListPage],
  ['používatelia', UserListPage],
])('oprávnenie na zoznam – %s', (_name, Page) => {
  beforeEach(() => localStorage.clear());

  it('tréner uvidí hlášku o chýbajúcom oprávnení', async () => {
    await renderList(<Page />, { user: appUser() });
    expect(denied()).toBeTruthy();
  });

  it('admin hlášku neuvidí', async () => {
    await renderList(<Page />, { user: appUser(), isAdmin: () => true });
    expect(denied()).toBeNull();
  });

  it('kým sa používateľ načítava, hláška sa nezobrazí', async () => {
    await renderList(<Page />, { userLoading: true });
    expect(denied()).toBeNull();
  });
});

it('správca programu má prístup k registráciám, nie k tímom', async () => {
  await renderList(<RegistrationsPage />, { user: appUser([{ id: 'p1' }]) });
  expect(denied()).toBeNull();
  cleanup();
  await renderList(<TeamListPage />, { user: appUser([{ id: 'p1' }]) });
  expect(denied()).toBeTruthy();
});
