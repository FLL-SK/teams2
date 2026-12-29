import { render, screen } from '@testing-library/react';
import { Grommet, ResponsiveContext } from 'grommet';
import { LabelValue } from './label-value';
import { LabelValueGroup } from './label-value-group';

const renderAt = (size: string) =>
  render(
    <Grommet>
      <ResponsiveContext.Provider value={size}>
        <LabelValueGroup direction="row" labelWidth="350px">
          <LabelValue label="Názov" value="Žabky" />
          {/* smer zadaný priamo na položke nesmie mobilné rozloženie zrušiť */}
          <LabelValue label="Termín" value="1. 1. 2027" direction="row" labelWidth="250px" />
        </LabelValueGroup>
      </ResponsiveContext.Provider>
    </Grommet>,
  );

const layoutOf = (label: string) => {
  const labelBox = screen.getByText(label).parentElement!;
  return {
    direction: getComputedStyle(labelBox.parentElement!).flexDirection,
    labelWidth: getComputedStyle(labelBox).width,
  };
};

describe('LabelValue', () => {
  it('na počítači je popisok vedľa hodnoty so zadanou šírkou', () => {
    renderAt('medium');
    expect(layoutOf('Názov')).toEqual({ direction: 'row', labelWidth: '350px' });
    expect(layoutOf('Termín')).toEqual({ direction: 'row', labelWidth: '250px' });
  });

  it('na telefóne je popisok nad hodnotou na celú šírku (#265)', () => {
    renderAt('small');
    expect(layoutOf('Názov')).toEqual({ direction: 'column', labelWidth: '100%' });
    expect(layoutOf('Termín')).toEqual({ direction: 'column', labelWidth: '100%' });
    expect(screen.getByText('Žabky')).toBeTruthy();
  });
});
