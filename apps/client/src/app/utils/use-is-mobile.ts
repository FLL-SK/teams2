import { useContext } from 'react';
import { ResponsiveContext } from 'grommet';

/** Mobilné rozloženie – šírka okna do 768 px (breakpoint `small` v Grommete, rovnaký používa `Layer`). */
export const useIsMobile = () => useContext(ResponsiveContext) === 'small';
