import {
  Anchor,
  Heading,
  Image,
  Paragraph,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHeader,
  TableRow,
} from 'grommet';
import Markdown, { MarkdownToJSX } from 'markdown-to-jsx';

/** menšie nadpisy – texty sa zobrazujú v paneloch a bočných lištách */
const heading = (level: 1 | 2 | 3 | 4 | 5 | 6) => ({
  component: Heading,
  props: { level, size: 'small', fill: true },
});

/**
 * Raw HTML sa nerenderuje (texty píšu aj správcovia turnajov a JWT je v localStorage – XSS by
 * znamenalo prevzatie účtu). #284
 * Nebezpečné URL (`javascript:`, `data:` …) odstraňuje predvolený sanitizer knižnice.
 *
 * Elementy sa vykresľujú komponentmi Grommetu; `fill` ruší ich predvolenú maximálnu šírku
 * (odsek 432px). #261, #315
 */
const MARKDOWN_OPTIONS: MarkdownToJSX.Options = {
  disableParsingRawHTML: true,
  overrides: {
    h1: heading(1),
    h2: heading(2),
    h3: heading(3),
    h4: heading(4),
    h5: heading(5),
    h6: heading(6),
    p: { component: Paragraph, props: { fill: true } },
    a: { component: Anchor, props: { target: '_blank', rel: 'noopener noreferrer' } },
    img: { component: Image },
    table: { component: Table },
    thead: { component: TableHeader },
    tbody: { component: TableBody },
    tfoot: { component: TableFooter },
    tr: { component: TableRow },
    th: { component: TableCell },
    td: { component: TableCell, props: { plain: true } },
  },
};

/**
 * Jednotné zobrazenie markdownu v aplikácii. Používaj ho namiesto `Markdown` z Grommetu, ktorý
 * obsahuje vlastnú staršiu verziu markdown-to-jsx a obmedzuje šírku odsekov.
 */
export function MD({ children }: { children: string }) {
  return <Markdown options={MARKDOWN_OPTIONS}>{children}</Markdown>;
}
