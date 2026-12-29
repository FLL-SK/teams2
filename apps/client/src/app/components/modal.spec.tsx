import { fireEvent, render, screen } from '@testing-library/react';
import { Grommet, ResponsiveContext } from 'grommet';
import { Modal } from './modal';
import { ClosableSidebar } from './sidebar';

const renderAt = (size: string, element: React.ReactNode) =>
  render(
    <Grommet>
      <ResponsiveContext.Provider value={size}>{element}</ResponsiveContext.Provider>
    </Grommet>,
  );

/** je niektorý z nadradených prvkov široký presne `width`? */
const hasAncestorWithWidth = (el: HTMLElement, width: string) => {
  for (let e = el.parentElement; e; e = e.parentElement) {
    if (getComputedStyle(e).width === width) return true;
  }
  return false;
};

// Grommet Layer necháva po odpojení chvíľu kópiu v DOM (animácia zatvorenia)
beforeEach(() => {
  document.body.innerHTML = '';
});

describe('Modal', () => {
  const modal = (onClose = vi.fn()) => (
    <Modal title="Detaily" onClose={onClose} width="700px" footer={<span>Pätička</span>}>
      <p>Obsah</p>
    </Modal>
  );

  it('na počítači má zadanú šírku', () => {
    renderAt('medium', modal());
    expect(hasAncestorWithWidth(screen.getByText('Obsah'), '700px')).toBe(true);
  });

  it('na telefóne ignoruje zadanú šírku a dá sa zavrieť (#265)', () => {
    const onClose = vi.fn();
    renderAt('small', modal(onClose));
    expect(hasAncestorWithWidth(screen.getByText('Obsah'), '700px')).toBe(false);
    expect(screen.getByText('Pätička')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Zavrieť' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('zmena rozloženia (otočenie telefónu)', () => {
  const at = (size: string, element: React.ReactNode) => (
    <Grommet>
      <ResponsiveContext.Provider value={size}>{element}</ResponsiveContext.Provider>
    </Grommet>
  );

  it.each([
    [
      'Modal',
      <Modal key="m" title="Detaily" onClose={vi.fn()} width="700px">
        <input aria-label="Názov" />
      </Modal>,
    ],
    [
      'ClosableSidebar',
      <ClosableSidebar key="s" show title="Filter" onClose={vi.fn()}>
        <input aria-label="Názov" />
      </ClosableSidebar>,
    ],
  ])('%s nezahodí rozpísaný formulár', (_name, element) => {
    const { rerender } = render(at('small', element));
    fireEvent.change(screen.getByLabelText('Názov'), { target: { value: 'rozpísané' } });

    rerender(at('medium', element));
    expect((screen.getByLabelText('Názov') as HTMLInputElement).value).toBe('rozpísané');
  });
});

describe('ClosableSidebar', () => {
  const sidebar = (onClose = vi.fn()) => (
    <ClosableSidebar show title="Filter" width="350px" onClose={onClose}>
      <p>Obsah</p>
    </ClosableSidebar>
  );

  it('na počítači má zadanú šírku', () => {
    renderAt('medium', sidebar());
    expect(hasAncestorWithWidth(screen.getByText('Obsah'), '350px')).toBe(true);
  });

  it('na telefóne je na celú šírku a dá sa zavrieť (#265)', () => {
    const onClose = vi.fn();
    renderAt('small', sidebar(onClose));
    expect(hasAncestorWithWidth(screen.getByText('Obsah'), '350px')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Zavrieť' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
