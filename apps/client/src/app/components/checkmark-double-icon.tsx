import { Blank, Icon } from 'grommet-icons';

/** Dvojitá fajka v štýle `Checkmark` – v grommet-icons chýba. */
export const CheckmarkDouble: Icon = (props) => (
  <Blank a11yTitle="CheckmarkDouble" {...props}>
    <path fill="none" stroke="#000" strokeWidth="2" d="m1 14 5 5L17 5M11 18l1 1L23 5" />
  </Blank>
);
