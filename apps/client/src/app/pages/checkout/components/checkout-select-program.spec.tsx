import { fireEvent, render, screen } from '@testing-library/react';
import { ApolloProvider } from '@apollo/client/react';
import { createMockApi } from '../../../../test/mock-api';
import { CheckoutSelectProgram } from './checkout-select-program';
import { CheckoutDetails } from './types';

const DISABLED = 'Do tohto programu sa už nemôžete prihlásiť.';

const renderSelect = async (
  program: object,
  props: { ignorePrograms?: string[]; details?: Partial<CheckoutDetails> } = {},
) => {
  const onSubmit = vi.fn();
  const api = createMockApi({
    getPrograms: () => ({ getPrograms: [{ id: 'p1', name: 'Explore', regCount: 0, ...program }] }),
  });
  render(
    <ApolloProvider client={api.client}>
      <CheckoutSelectProgram
        details={{ teamId: 't1', type: 'NORMAL', ...props.details }}
        ignorePrograms={props.ignorePrograms}
        onSubmit={onSubmit}
        nextStep={vi.fn()}
        prevStep={vi.fn()}
        cancel={vi.fn()}
      />
    </ApolloProvider>,
  );
  return { api, onSubmit, tile: await screen.findByText('Explore') };
};

describe('CheckoutSelectProgram', () => {
  it('ponúkne iba aktívne programy a výber odovzdá ďalej', async () => {
    const { api, onSubmit, tile } = await renderSelect({});
    expect(api.callsOf('getPrograms')).toEqual([{ filter: { isActive: true } }]);

    fireEvent.click(tile);
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
  });

  it('naplnený program sa nedá vybrať', async () => {
    const { onSubmit, tile } = await renderSelect({ maxTeams: 10, regCount: 10 });
    expect(screen.getByText('Program je naplnený')).toBeTruthy();
    expect(screen.getByText(DISABLED)).toBeTruthy();

    fireEvent.click(tile);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('program, v ktorom už tím je, sa nedá vybrať', async () => {
    const { onSubmit, tile } = await renderSelect({}, { ignorePrograms: ['p1'] });
    expect(screen.getByText(DISABLED)).toBeTruthy();

    fireEvent.click(tile);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('na posledné miesta upozorní, ale výber povolí', async () => {
    const { onSubmit, tile } = await renderSelect({ maxTeams: 10, regCount: 8 });
    expect(screen.getByText('Posledné miesta')).toBeTruthy();

    fireEvent.click(tile);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('pokračovať sa dá až po výbere programu', async () => {
    await renderSelect({});
    expect(screen.getByRole('button', { name: 'Pokračovať' })).toHaveProperty('disabled', true);
  });

  it('s vybraným programom sa dá pokračovať', async () => {
    await renderSelect({}, { details: { program: { id: 'p1' } as CheckoutDetails['program'] } });
    expect(screen.getByRole('button', { name: 'Pokračovať' })).toHaveProperty('disabled', false);
  });
});
