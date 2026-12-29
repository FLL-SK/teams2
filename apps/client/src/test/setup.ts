import { configure } from '@testing-library/react';

configure({
  // predvolená 1 s na zaťaženom stroji (CI s pokrytím) na stránky s viacerými dotazmi nestačí
  asyncUtilTimeout: 5000,
  // kontrola viditeľnosti pri *ByRole prepočítava štýly celého stromu – s Grommetom je veľmi pomalá
  defaultHidden: true,
});
