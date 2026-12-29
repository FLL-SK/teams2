import { Box, BoxExtendedProps } from 'grommet';

/** Riadok tlačidiel (prípadne s textom), ktorý sa na úzkej obrazovke zalomí pod seba.
 * `cssGap` – inak Grommet vkladá medzi položky medzery, ktoré pod sebou nefungujú. */
export const ButtonRow = ({ children, ...boxProps }: BoxExtendedProps) => (
  <Box direction="row" gap="small" wrap cssGap {...boxProps}>
    {children}
  </Box>
);
