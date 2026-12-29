import { render } from '@testing-library/react';
import { Grommet } from 'grommet';
import { Note } from '../_generated/graphql';
import { defaultTheme } from '../theme';
import { NoteDetail } from './note-detail';

vi.mock('./app-user/use-app-user', () => ({
  useAppUser: () => ({ user: { id: 'u1' }, isAdmin: () => false }),
}));

const renderNote = (text: string) => {
  const note = {
    id: 'n1',
    text,
    createdOn: '2026-01-01T10:00:00.000Z',
    createdBy: 'u1',
  } as Note;
  return render(
    <Grommet theme={defaultTheme}>
      <NoteDetail note={note} />
    </Grommet>,
  ).container;
};

describe('NoteDetail', () => {
  // #315
  it('odseky viacodsekovej poznámky nemajú obmedzenú šírku', () => {
    const paragraphs = [...renderNote('prvý odsek\n\ndruhý odsek').querySelectorAll('p')];
    expect(paragraphs.map((p) => p.textContent)).toEqual(['prvý odsek', 'druhý odsek']);
    paragraphs.forEach((p) => expect(getComputedStyle(p).maxWidth).toBe('none'));
  });

  // #284
  it('raw HTML v poznámke sa nevyrenderuje', () => {
    const container = renderNote('<iframe src="https://x"></iframe> text');
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.textContent).toContain('text');
  });
});
