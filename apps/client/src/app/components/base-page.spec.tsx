import React, { useState } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { Grommet, ResponsiveContext } from 'grommet';
import { createMockApi } from '../../test/mock-api';
import { renderPage } from '../../test/render-page';
import { BasePage } from './base-page';

const auth = vi.hoisted(() => ({
  isAuthenticated: true,
  user: { id: 'u1' },
  logout: vi.fn(),
}));
vi.mock('@teams2/auth-react', () => ({ useAuthenticate: () => auth }));
vi.mock('./dialogs/force-gdpr', () => ({ ForceGdprDialog: () => null }));

const Resizable = ({ initial, children }: { initial: string; children: React.ReactNode }) => {
  const [size, setSize] = useState(initial);
  resizeTo = setSize;
  return <ResponsiveContext.Provider value={size}>{children}</ResponsiveContext.Provider>;
};
let resizeTo: (size: string) => void;

const renderAt = (size: string) => {
  const api = createMockApi({
    getSettings: () => ({ getSettings: { id: 's1' } }),
    getRegistrationsCount: ({ filter }) => ({
      getRegistrationsCount: (filter as { onlyUnconfirmed?: boolean }).onlyUnconfirmed ? 3 : 0,
    }),
  });
  renderPage(
    <Grommet>
      <Resizable initial={size}>
        <BasePage title="Tímy">
          <p>Obsah</p>
          <input aria-label="Poznámka" />
        </BasePage>
      </Resizable>
    </Grommet>,
    {
      route: '/teams',
      url: '/teams',
      api,
      user: { isAdmin: () => true, user: { id: 'u1', isAdmin: true } as never },
    },
  );
  return { resize: (to: string) => act(() => resizeTo(to)) };
};

const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Otvoriť menu' }));

describe('BasePage', () => {
  beforeEach(() => auth.logout.mockClear());

  it('na počítači je menu stále viditeľné', () => {
    renderAt('medium');
    expect(screen.getByRole('button', { name: 'Turnaje' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Otvoriť menu' })).toBeNull();
    expect(screen.getByText('Obsah')).toBeTruthy();
  });

  it('na telefóne sa menu otvorí tlačidlom v hornej lište (#265)', async () => {
    renderAt('small');
    expect(screen.getByText('Tímy')).toBeTruthy();
    expect(screen.getByText('Obsah')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Turnaje' })).toBeNull();

    openMenu();
    expect(screen.getByRole('button', { name: 'Turnaje' })).toBeTruthy();
    // význam odznaku je text, nie bublina po prejdení myšou
    expect(await screen.findByText('3 nepotvrdené')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Zavrieť menu' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Turnaje' })).toBeNull());
  });

  it('výber položky v mobilnom menu prejde na stránku a menu zavrie', async () => {
    renderAt('small');
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Turnaje' }));

    expect((await screen.findByTestId('location')).textContent).toBe('/events');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Turnaje' })).toBeNull());
  });

  it('výber aktuálnej stránky menu tiež zavrie', async () => {
    renderAt('small');
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Tímy' }));

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Turnaje' })).toBeNull());
    expect(screen.getByText('Obsah')).toBeTruthy();
  });

  it('zmena rozloženia (otočenie telefónu) nezahodí rozpísaný obsah', () => {
    const { resize } = renderAt('small');
    fireEvent.change(screen.getByLabelText('Poznámka'), { target: { value: 'rozpísané' } });

    resize('medium');
    expect(screen.queryByRole('button', { name: 'Otvoriť menu' })).toBeNull();
    expect((screen.getByLabelText('Poznámka') as HTMLInputElement).value).toBe('rozpísané');
  });

  it('z mobilného menu sa dá odhlásiť', () => {
    renderAt('small');
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: 'Odhlásiť sa' }));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
