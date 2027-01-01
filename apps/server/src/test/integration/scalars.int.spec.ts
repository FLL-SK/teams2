import { parse } from 'graphql';
import { startTestServer, TestServer } from '../test-server';

/** Vlastné skaláry `ID` a `DateTime` cez celý server – vstup v premenných aj priamo v dotaze (#340) */
describe('skaláry ID a DateTime (#340)', () => {
  let srv: TestServer;
  let token: string;

  beforeAll(async () => {
    srv = await startTestServer();
    token = await srv.loginAs(srv.data.users.admin.username, srv.data.users.admin.password);
  });
  afterAll(async () => {
    await srv?.stop();
  });

  const updateEventDate = (date: unknown) =>
    srv.gql<{ updateEvent: { event: { date: string | null } } }>(
      parse(`mutation ($id: ID!, $input: UpdateEventInput!) {
        updateEvent(id: $id, input: $input) { event { date } }
      }`),
      { id: srv.data.events.Event1, input: { date } },
      token,
    );

  it('platný DateTime sa uloží a vráti ako ISO reťazec', async () => {
    const date = '2030-05-01T10:00:00.000Z';
    const res = await updateEventDate(date);
    expect(res.errors).toBeUndefined();
    expect(res.data?.updateEvent.event.date).toBe(date);
  });

  it('neplatný DateTime v premennej vráti BAD_USER_INPUT', async () => {
    const res = await updateEventDate('zajtra');
    expect(res.status).toBe(400);
    expect(res.errors?.[0].extensions?.code).toBe('BAD_USER_INPUT');
    expect(res.errors?.[0].message).toContain('Wrong DateTime format.');
  });

  it('neplatné ID v premennej vráti BAD_USER_INPUT', async () => {
    const res = await srv.gql(
      parse('query ($id: ID!) { getUser(id: $id) { id } }'),
      { id: 'zle-id' },
      token,
    );
    expect(res.status).toBe(400);
    expect(res.errors?.[0].extensions?.code).toBe('BAD_USER_INPUT');
    expect(res.errors?.[0].message).toContain('Wrong ID format.');
  });

  it('ID zapísané priamo v dotaze', async () => {
    const { id } = srv.data.users.coach1;
    const ok = await srv.gql(parse(`{ getUser(id: "${id}") { id } }`), {}, token);
    expect(ok.errors).toBeUndefined();
    expect(ok.data?.getUser).toEqual({ id });

    const bad = await srv.gql(parse('{ getUser(id: "zle-id") { id } }'), {}, token);
    expect(bad.status).toBe(400);
    expect(bad.errors?.[0].message).toContain('Wrong ID format.');
  });
});
