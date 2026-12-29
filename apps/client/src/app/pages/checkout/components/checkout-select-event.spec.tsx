import { fireEvent, render, screen } from '@testing-library/react';
import { ApolloClient, InMemoryCache } from '@apollo/client';
import { ApolloProvider } from '@apollo/client/react';
import { MockLink } from '@apollo/client/testing';
import { AppUserContext, AppUserContextData } from '../../../components/app-user/app-user-provider';
import {
  EventListFragmentFragment,
  GetEventsDocument,
  TeamRegistrationFragmentFragment,
} from '../../../_generated/graphql';
import { CheckoutSelectEvent } from './checkout-select-event';
import { CheckoutDetails } from './types';

vi.mock('../../../components/event-list-tile', () => ({
  EventListTile: (p: {
    event: EventListFragmentFragment;
    disabled?: boolean;
    showNotice?: { notice: string };
    onClick: () => void;
  }) => (
    <button disabled={p.disabled} onClick={p.onClick}>
      {p.event.name}: {p.showNotice?.notice}
    </button>
  ),
}));

const NOTICE = /Tím je už registrovaný na iný turnaj/;
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

const registration = (over: object = {}, event: object = {}) =>
  ({
    programId: 'p1',
    eventId: 'e1',
    canceledOn: null,
    event: { id: 'e1', date: inDays(10), deletedOn: null, archivedOn: null, ...event },
    ...over,
  }) as unknown as TeamRegistrationFragmentFragment;

const renderSelect = async (registrations: TeamRegistrationFragmentFragment[], admin = false) => {
  const onSubmit = vi.fn();
  const link = new MockLink([
    {
      request: {
        query: GetEventsDocument,
        variables: { filter: { programId: 'p1', isActive: true } },
      },
      result: {
        data: {
          getEvents: [
            {
              __typename: 'Event',
              id: 'e2',
              name: 'Turnaj 2',
              date: inDays(20),
              invitedTeamsIds: [],
            },
          ],
        },
      },
    },
  ]);
  const client = new ApolloClient({ cache: new InMemoryCache(), link });
  render(
    <ApolloProvider client={client}>
      <AppUserContext.Provider value={{ isAdmin: () => admin } as unknown as AppUserContextData}>
        <CheckoutSelectEvent
          details={{ teamId: 't1', type: 'NORMAL', program: { id: 'p1' } } as CheckoutDetails}
          teamRegistrations={registrations}
          onSubmit={onSubmit}
          nextStep={vi.fn()}
          prevStep={vi.fn()}
          cancel={vi.fn()}
        />
      </AppUserContext.Provider>
    </ApolloProvider>,
  );
  return { tile: await screen.findByRole('button', { name: /Turnaj 2/ }), onSubmit };
};

describe('CheckoutSelectEvent – jeden neodohraný turnaj v programe (#241)', () => {
  it.each([
    ['budúci', {}],
    ['dnešný', { date: new Date(new Date().setHours(0, 0, 0, 0)).toISOString() }],
    ['nedatovaný', { date: null }],
  ])('registrácia na %s turnaj zablokuje ostatné', async (_name, event) => {
    const { tile } = await renderSelect([registration({}, event)]);
    expect(tile).toHaveProperty('disabled', true);
    expect(tile.textContent).toMatch(NOTICE);
  });

  it.each([
    ['zrušená registrácia', registration({ canceledOn: inDays(-1) })],
    ['odohraný turnaj', registration({}, { date: inDays(-2) })],
    ['zmazaný turnaj', registration({}, { deletedOn: inDays(-1) })],
    ['archivovaný turnaj', registration({}, { archivedOn: inDays(-1) })],
    ['iný program', registration({ programId: 'p2' })],
    ['registrácia do programu', registration({ eventId: null, event: null })],
  ])('%s neblokuje', async (_name, reg) => {
    const { tile, onSubmit } = await renderSelect([reg]);
    expect(tile.textContent).not.toMatch(NOTICE);
    fireEvent.click(tile);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('admin má výnimku', async () => {
    const { tile } = await renderSelect([registration()], true);
    expect(tile).toHaveProperty('disabled', false);
  });
});
