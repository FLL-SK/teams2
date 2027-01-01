import { startTestServer, TestServer } from '../test-server';
import * as G from '../client-documents';
import {
  eventRepository,
  invoiceItemRepository,
  registrationRepository,
  teamRepository,
} from '../../app/models';

/**
 * #339 – turnaj preberá poplatky programu, iba ak je to zapnuté.
 * Seed: Program1 má poplatky Item1 a Item2, Event3 vlastný poplatok Item99 (ownFeesAllowed),
 * Team1 má fakturačnú aj dodaciu adresu, Team3 nemá žiadnu z nich.
 */
describe('poplatky registrácie na turnaj (#339)', () => {
  let srv: TestServer;
  let token: string;

  beforeAll(async () => {
    srv = await startTestServer();
    token = await srv.loginAs(srv.data.users.admin.username, srv.data.users.admin.password);
  });
  afterAll(async () => {
    await srv?.stop();
  });

  const register = async (team: 'Team1' | 'Team3', fees: object, keepItems = true) => {
    const eventId = srv.data.events.Event3;
    const teamId = srv.data.teams[team];
    await registrationRepository.deleteMany({ eventId, teamId });
    await eventRepository.updateOne(
      { _id: eventId },
      { ownFeesAllowed: false, inheritProgramFees: false, ...fees },
    );
    if (!keepItems) {
      await invoiceItemRepository.deleteMany({ eventId });
    }
    const res = await srv.gql<G.CreateEventRegistrationMutation>(
      G.CreateEventRegistrationDocument,
      { eventId, teamId, input: { type: 'NORMAL' } },
      token,
    );
    expect(res.errors).toBeUndefined();
    const payload = res.data!.createEventRegistration;
    const reg = await registrationRepository.findOne({ eventId, teamId }).lean();
    const items = reg ? await invoiceItemRepository.find({ registrationId: reg._id }).lean() : [];
    return {
      errors: (payload.errors ?? []).map((e) => e.code),
      reg,
      fees: items.map((i) => i.text).sort(),
    };
  };

  it('predvolene sa nepreberú poplatky programu ani nepovolené poplatky turnaja', async () => {
    expect(await register('Team1', {})).toMatchObject({ errors: [], fees: [] });
  });

  it('povolené vlastné poplatky sa skopírujú do registrácie', async () => {
    const r = await register('Team1', { ownFeesAllowed: true, inheritProgramFees: true });
    expect(r).toMatchObject({ errors: [], fees: ['Item99'] });
  });

  it('so zapnutým preberaním sa skopírujú poplatky programu', async () => {
    const r = await register('Team1', { inheritProgramFees: true });
    expect(r).toMatchObject({ errors: [], fees: ['Item1', 'Item2'] });
  });

  it('bez poplatkov netreba fakturačnú adresu – použije sa adresa tímu', async () => {
    const r = await register('Team3', {});
    expect(r.errors).toEqual([]);
    const team = await teamRepository.findById(srv.data.teams.Team3).lean();
    expect(r.reg?.billTo.name).toBe(team?.address.name);
    expect(r.reg?.shipTo.name).toBe(team?.address.name);
  });

  it('s poplatkami je fakturačná adresa povinná', async () => {
    const r = await register('Team3', { ownFeesAllowed: true });
    expect(r.errors).toEqual(['registration_failed', 'team_addresses_missing']);
    expect(r.reg).toBeNull();
  });

  it('povolené vlastné poplatky bez položiek neprevezmú poplatky programu', async () => {
    const r = await register('Team1', { ownFeesAllowed: true }, false);
    expect(r).toMatchObject({ errors: [], fees: [] });
  });

  it('nastavenie sa uloží cez updateEvent', async () => {
    const res = await srv.gql<G.UpdateEventMutation>(
      G.UpdateEventDocument,
      { id: srv.data.events.Event1, input: { inheritProgramFees: true } },
      token,
    );
    expect(res.data?.updateEvent.event?.inheritProgramFees).toBe(true);
  });
});
