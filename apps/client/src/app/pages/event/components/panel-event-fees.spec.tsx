import { screen } from '@testing-library/react';
import { EventFragmentFragment } from '../../../_generated/graphql';
import { createMockApi } from '../../../../test/mock-api';
import { renderPage } from '../../../../test/render-page';
import { PanelEventFees } from './panel-event-fees';

const fee = (id: string, text: string, isPublic = true) => ({
  id,
  lineNo: 1,
  text,
  quantity: 1,
  unitPrice: 50,
  public: isPublic,
});

const renderPanel = (overrides: object, publicOnly = true) =>
  renderPage(
    <PanelEventFees
      event={
        {
          id: 'e1',
          program: { id: 'p1', invoiceItems: [fee('i1', 'Poplatok programu')] },
          invoiceItems: [],
          ...overrides,
        } as unknown as EventFragmentFragment
      }
      publicOnly={publicOnly}
    />,
    { route: '/event', url: '/event', api: createMockApi({}) },
  );

describe('PanelEventFees (#339)', () => {
  it.each([
    ['predvolene', {}],
    ['s vlastnými poplatkami bez položiek', { ownFeesAllowed: true }],
    [
      's vlastnými poplatkami aj zapnutým preberaním',
      { ownFeesAllowed: true, inheritProgramFees: true },
    ],
  ])('%s nezobrazí poplatky programu', (_name, overrides) => {
    renderPanel(overrides);
    expect(screen.getByText('Tento turnaj nemá vlastné poplatky.')).toBeTruthy();
    expect(screen.queryByText('Poplatok programu')).toBeNull();
  });

  it('so zapnutým preberaním zobrazí poplatky programu', () => {
    renderPanel({ inheritProgramFees: true });
    expect(screen.getByText(/preberá poplatky z programu/)).toBeTruthy();
    expect(screen.getAllByText('Poplatok programu').length).toBeGreaterThan(0);
  });

  it('zobrazí vlastné poplatky, tréner iba verejné', () => {
    renderPanel({
      ownFeesAllowed: true,
      invoiceItems: [fee('i2', 'Verejný poplatok'), fee('i3', 'Interný poplatok', false)],
    });
    expect(screen.getAllByText('Verejný poplatok').length).toBeGreaterThan(0);
    expect(screen.queryByText('Interný poplatok')).toBeNull();
  });
});
