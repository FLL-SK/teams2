import { render } from '@testing-library/react';
import { Grommet } from 'grommet';
import { defaultTheme } from '../theme';
import { MD } from './md';

// #284 – markdown od používateľov (podmienky turnaja, poznámky) nesmie vložiť HTML ani skript
describe('MD – bezpečný markdown', () => {
  it('raw HTML sa nevyrenderuje ako element', () => {
    const { container } = render(
      <MD>{'Text <img src="x" onerror="alert(1)"> a <script>alert(1)</script> **tučne**'}</MD>,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('strong')?.textContent).toBe('tučne');
  });

  it('odkaz s javascript: URL nemá nebezpečný href, bežný odkaz sa otvorí v novom okne', () => {
    const { container } = render(
      <MD>{'[zlý](javascript:alert(1)) a [dobrý](https://example.com)'}</MD>,
    );
    const links = [...container.querySelectorAll('a')];
    expect(links.some((a) => (a.getAttribute('href') ?? '').startsWith('javascript:'))).toBe(false);
    const good = links.find((a) => a.textContent === 'dobrý');
    expect(good?.getAttribute('href')).toBe('https://example.com');
    expect(good?.getAttribute('target')).toBe('_blank');
  });
});

// #261, #315 – jednotný vzhľad markdownu v celej aplikácii
describe('MD – vzhľad', () => {
  const renderMd = (text: string) =>
    render(
      <Grommet theme={defaultTheme}>
        <MD>{text}</MD>
      </Grommet>,
    ).container;

  it('odseky a nadpisy nemajú obmedzenú šírku', () => {
    const container = renderMd('# H1\n\n## H2\n\n### H3\n\n#### H4\n\nprvý\n\ndruhý');
    const elements = [...container.querySelectorAll('p, h1, h2, h3, h4')];
    expect(elements).toHaveLength(6);
    elements.forEach((el) => expect(getComputedStyle(el).maxWidth).toBe('none'));
  });

  it('nadpisy sú zmenšené, aby sa hodili do panelov', () => {
    const container = renderMd('# H1\n\n## H2');
    const size = (selector: string) =>
      parseInt(getComputedStyle(container.querySelector(selector)!).fontSize);
    expect(size('h1')).toBeLessThan(40);
    expect(size('h2')).toBeLessThan(size('h1'));
  });

  it('používa komponenty Grommetu', () => {
    const container = renderMd(
      '# Nadpis\n\nodsek\n\n[odkaz](https://example.com)\n\n| a | b |\n|---|---|\n| 1 | 2 |',
    );
    const className = (selector: string) => container.querySelector(selector)?.className;
    expect(className('h1')).toContain('StyledHeading');
    expect(className('p')).toContain('StyledParagraph');
    expect(className('a')).toContain('StyledAnchor');
    expect(className('table')).toContain('StyledTable');
    expect(container.querySelector('tbody')?.textContent).toBe('12');
  });

  it('odkaz s textom „x“ sa nezmení na zaškrtávacie políčko', () => {
    const container = renderMd('pozri [x](https://example.com)');
    expect(container.querySelector('input')).toBeNull();
    expect(container.querySelector('a')?.textContent).toBe('x');
  });
});
