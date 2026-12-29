import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RegistrationType } from '../../../_generated/graphql';
import { CheckoutSelectType } from './checkout-select-type';
import { CheckoutDetails } from './types';

const renderSelect = (regTypesAllowed: RegistrationType[]) => {
  const onSubmit = vi.fn();
  const nextStep = vi.fn();
  render(
    <CheckoutSelectType
      details={
        {
          teamId: 't1',
          type: 'NORMAL',
          program: { id: 'p1', maxTeamSize: 10, regTypesAllowed },
        } as CheckoutDetails
      }
      onSubmit={onSubmit}
      nextStep={nextStep}
      prevStep={vi.fn()}
      cancel={vi.fn()}
    />,
  );
  return { onSubmit, nextStep };
};

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Pokračovať' }));

describe('CheckoutSelectType', () => {
  it('normálna registrácia sa nepýta na počty', async () => {
    const { onSubmit, nextStep } = renderSelect(['NORMAL', 'CLASS_PACK']);
    expect(screen.queryAllByRole('slider')).toHaveLength(0);

    submit();
    await waitFor(() => expect(nextStep).toHaveBeenCalled());
    const details = onSubmit.mock.calls[0][0];
    expect(details.type).toBe('NORMAL');
    expect(details).not.toHaveProperty('setCount');
  });

  it('class-pack odovzdá zadané počty tímov, detí a súprav', async () => {
    const { onSubmit } = renderSelect(['NORMAL', 'CLASS_PACK']);
    fireEvent.click(screen.getByRole('radio', { name: 'class-pack' }));

    const [teams, children, sets] = await screen.findAllByRole('slider');
    // predvolený počet detí je veľkosť tímu v programe
    expect((children as HTMLInputElement).value).toBe('10');
    fireEvent.change(teams, { target: { value: '3' } });
    fireEvent.change(children, { target: { value: '25' } });
    fireEvent.change(sets, { target: { value: '4' } });

    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const details = onSubmit.mock.calls[0][0];
    expect(details.type).toBe('CLASS_PACK');
    // RangeInput vracia text, na čísla ho prevádza až odoslanie registrácie
    expect([details.teamsImpacted, details.childrenImpacted, details.setCount].map(Number)).toEqual(
      [3, 25, 4],
    );
  });

  it('jediný povolený typ sa vyberie sám', async () => {
    const { onSubmit } = renderSelect(['CLASS_PACK']);
    expect(screen.getAllByRole('radio')).toHaveLength(1);

    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].type).toBe('CLASS_PACK');
  });
});
