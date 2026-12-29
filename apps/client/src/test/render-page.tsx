import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { ApolloProvider } from '@apollo/client/react';
import { vi } from 'vitest';
import { AppUserContext, AppUserContextData } from '../app/components/app-user/app-user-provider';
import { NotificationContext } from '../app/components/notifications/notification-provider';
import { MockApi } from './mock-api';

interface RenderPageOptions {
  /** Cesta routy, napr. `/event/:id`. */
  route: string;
  /** Otvorená adresa, napr. `/event/e1`. */
  url: string;
  api: MockApi;
  user?: Partial<AppUserContextData>;
}

const CurrentLocation = () => <div data-testid="location">{useLocation().pathname}</div>;

/** Vykreslí stránku s routerom, mock API, používateľom (predvolene bez práv) a notifikáciami. */
export function renderPage(page: React.ReactNode, { route, url, api, user }: RenderPageOptions) {
  const notify = { error: vi.fn(), info: vi.fn(), fatal: vi.fn() };
  const appUser: AppUserContextData = {
    userLoading: false,
    refresh: () => Promise.resolve(),
    isTeamCoach: () => false,
    isEventManager: () => false,
    isProgramManager: () => false,
    isAdmin: () => false,
    isSuperAdmin: () => false,
    isUser: () => false,
    xOut: () => 'xxx',
    ...user,
  };

  render(
    <ApolloProvider client={api.client}>
      <NotificationContext.Provider
        value={{ notifications: [], notify, remove: () => null, clear: () => null }}
      >
        <AppUserContext.Provider value={appUser}>
          <MemoryRouter initialEntries={[url]}>
            <Routes>
              <Route path={route} element={page} />
              {/* cieľ navigácie mimo testovanej stránky */}
              <Route path="*" element={<CurrentLocation />} />
            </Routes>
          </MemoryRouter>
        </AppUserContext.Provider>
      </NotificationContext.Provider>
    </ApolloProvider>,
  );
  return { notify };
}
