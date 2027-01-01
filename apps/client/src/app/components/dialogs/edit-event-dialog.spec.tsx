import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { EventListFragmentFragment } from '../../_generated/graphql';
import { createMockApi } from '../../../test/mock-api';
import { renderPage } from '../../../test/render-page';
import { EditEventDialog } from './edit-event-dialog';

// Grommet Layer (portál, animácie) netreba – stačí obsah modálneho okna
vi.mock('../modal', () => ({
  Modal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const renderDialog = (event?: object) => {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  renderPage(
    <EditEventDialog
      show
      event={event as EventListFragmentFragment | undefined}
      onClose={vi.fn()}
      onSubmit={onSubmit}
    />,
    { route: '/', url: '/', api: createMockApi({}), user: { isAdmin: () => true } },
  );
  return onSubmit;
};

const inherit = () => screen.getByLabelText<HTMLInputElement>('Preberať poplatky z programu');

describe('EditEventDialog – poplatky (#339)', () => {
  it('nový turnaj poplatky z programu predvolene nepreberá', async () => {
    const onSubmit = renderDialog();
    expect(inherit().checked).toBe(false);
    fireEvent.change(document.querySelector('input[name="name"]')!, {
      target: { value: 'Turnaj' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Vytvoriť' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ inheritProgramFees: false })),
    );
  });

  it('preberanie sa dá zapnúť', async () => {
    const onSubmit = renderDialog({ id: 'e1', name: 'Turnaj' });
    fireEvent.click(inherit());
    fireEvent.click(screen.getByRole('button', { name: 'Uložiť' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ inheritProgramFees: true })),
    );
  });

  it('povolenie vlastných poplatkov preberanie vypne', async () => {
    const onSubmit = renderDialog({ id: 'e1', name: 'Turnaj', inheritProgramFees: true });
    fireEvent.click(screen.getByLabelText('Povoliť poplatky turnaja'));
    expect(inherit().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Uložiť' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ ownFeesAllowed: true, inheritProgramFees: false }),
      ),
    );
  });
});
