import { fireEvent, render, screen } from '@testing-library/react';
import { Grommet, ResponsiveContext } from 'grommet';
import {
  EventListFragmentFragment,
  FileFragmentFragment,
  InvoiceItemFragmentFragment,
} from '../_generated/graphql';
import { EventListTile } from './event-list-tile';
import { FileTile } from './file-tile';
import { InvoiceItemList } from './invoice-item-list';

// Riadky zoznamov s pevnými stĺpcami – na telefóne sa údaje skladajú pod seba (#265)

const renderAt = (size: string, element: React.ReactNode) =>
  render(
    <Grommet>
      <ResponsiveContext.Provider value={size}>{element}</ResponsiveContext.Provider>
    </Grommet>,
  );

describe('EventListTile', () => {
  const event = {
    id: 'e1',
    name: 'Turnaj Košice',
    date: '2027-01-08T00:00:00.000Z',
    registrationsCount: 3,
    maxTeams: 12,
    program: { id: 'p1', name: 'Explore' },
  } as EventListFragmentFragment;

  it('na počítači ukáže počet tímov pri ikone', () => {
    renderAt('medium', <EventListTile event={event} />);
    expect(screen.getByText('3/12')).toBeTruthy();
  });

  it('na telefóne má počet tímov textový popis a ostatné údaje zostanú', () => {
    renderAt(
      'small',
      <EventListTile event={event} disabled showNotice={{ notice: 'Turnaj je naplnený' }} />,
    );
    expect(screen.getByText('Turnaj Košice')).toBeTruthy();
    expect(screen.getByText('Explore')).toBeTruthy();
    expect(screen.getByText('8. 1. 2027')).toBeTruthy();
    expect(screen.getByText('Tímy: 3/12')).toBeTruthy();
    expect(screen.getByText('Turnaj je naplnený')).toBeTruthy();
    expect(screen.getByText('Na tento turnaj sa nedá registrovať.')).toBeTruthy();
  });

  it.each(['small', 'medium'])('odstránenie neotvorí turnaj (%s)', (size) => {
    const onClick = vi.fn();
    const onRemove = vi.fn();
    renderAt(size, <EventListTile event={event} onClick={onClick} onRemove={onRemove} />);

    fireEvent.click(screen.getByRole('button', { name: 'Odstrániť' }));
    expect(onRemove).toHaveBeenCalledWith(event);
    expect(onClick).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Turnaj Košice'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('InvoiceItemList', () => {
  const items = [
    { id: 'i1', text: 'Štartovné', note: 'za tím', quantity: 2, unitPrice: 150 },
  ] as InvoiceItemFragmentFragment[];

  it('na počítači má stĺpce množstvo a cena', () => {
    renderAt('medium', <InvoiceItemList items={items} />);
    expect(screen.getByText('Množstvo')).toBeTruthy();
    expect(screen.getByText('150')).toBeTruthy();
    expect(screen.getByText('300')).toBeTruthy();
  });

  it('na telefóne je množstvo a cena pod názvom položky', () => {
    renderAt('small', <InvoiceItemList items={items} />);
    expect(screen.queryByText('Množstvo')).toBeNull();
    expect(screen.getByText('2 × 150')).toBeTruthy();
    expect(screen.getByText('Spolu')).toBeTruthy();
    expect(screen.getByText('300')).toBeTruthy();
  });

  it('na telefóne sa dá položka upraviť aj odstrániť', () => {
    const onClick = vi.fn();
    const onRemove = vi.fn();
    renderAt(
      'small',
      <InvoiceItemList items={items} editable onClick={onClick} onRemove={onRemove} />,
    );
    fireEvent.click(screen.getByText('Štartovné'));
    expect(onClick).toHaveBeenCalledWith(items[0]);

    fireEvent.click(screen.getByRole('button'));
    expect(onRemove).toHaveBeenCalledWith(items[0]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('FileTile', () => {
  it('na telefóne sa dlhý názov súboru zalomí', () => {
    const name = 'pravidla_a_hodnotiace_harky_2026_2027_finalna_verzia.pdf';
    const file = { id: 'f1', name, size: 1500, url: 'http://x' } as FileFragmentFragment;
    renderAt('small', <FileTile file={file} readOnly />);
    expect(getComputedStyle(screen.getByText(name)).overflowWrap).toBe('anywhere');
  });
});
