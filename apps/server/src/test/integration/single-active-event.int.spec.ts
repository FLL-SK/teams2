import { ObjectId } from 'mongodb';
import { startTestServer, TestServer } from '../test-server';
import * as G from '../client-documents';
import { eventRepository, registrationRepository } from '../../app/models';

/**
 * #241 – tím môže mať v programe iba jeden turnaj, ktorý sa ešte neodohral.
 * Seed: Team1 (coach1) je registrovaný na Event1 (o 10 dní, Program1).
 */
describe('jeden neodohraný turnaj v programe (#241)', () => {
  const DAY = 86400000;
  let srv: TestServer;
  let targetId: ObjectId;
  let coach: string;
  let admin: string;

  beforeAll(async () => {
    srv = await startTestServer();
    const { users } = srv.data;
    coach = await srv.loginAs(users.coach1.username, users.coach1.password);
    admin = await srv.loginAs(users.admin.username, users.admin.password);
  });
  afterAll(async () => {
    await srv?.stop();
  });

  const createTarget = async (programId: string) =>
    (
      await eventRepository.create({
        name: `Cieľ ${new ObjectId().toString()}`,
        programId: new ObjectId(programId),
        date: new Date(Date.now() + 20 * DAY),
        managersIds: [],
        foodTypes: [],
      })
    )._id;

  beforeEach(async () => {
    const { events, eventRegistrations, programs } = srv.data;
    // východiskový stav: aktívna registrácia Team1 na budúci Event1
    await eventRepository.updateOne(
      { _id: events.Event1 },
      { date: new Date(Date.now() + 10 * DAY) },
    );
    await registrationRepository.updateOne(
      { _id: eventRegistrations['Event1/Team1'] },
      { canceledOn: null },
    );
    await registrationRepository.deleteMany({ eventId: targetId });
    targetId = await createTarget(programs.Program1);
  });

  const register = async (token: string) => {
    const res = await srv.gql<G.CreateEventRegistrationMutation>(
      G.CreateEventRegistrationDocument,
      { eventId: targetId.toString(), teamId: srv.data.teams.Team1, input: { type: 'NORMAL' } },
      token,
    );
    expect(res.errors).toBeUndefined();
    return (res.data?.createEventRegistration.errors ?? []).map((e) => e.code);
  };
  const stored = () =>
    registrationRepository.countDocuments({ eventId: targetId, teamId: srv.data.teams.Team1 });

  it('ďalší turnaj v programe sa odmietne a registrácia nevznikne', async () => {
    expect(await register(coach)).toEqual([
      'registration_failed',
      'team_registered_for_other_event',
    ]);
    expect(await stored()).toBe(0);
  });

  it('zrušená registrácia sa ignoruje', async () => {
    await registrationRepository.updateOne(
      { _id: srv.data.eventRegistrations['Event1/Team1'] },
      { canceledOn: new Date() },
    );
    expect(await register(coach)).toEqual([]);
    expect(await stored()).toBe(1);
  });

  it('po odohranom turnaji sa dá registrovať na ďalší', async () => {
    await eventRepository.updateOne(
      { _id: srv.data.events.Event1 },
      { date: new Date(Date.now() - 2 * DAY) },
    );
    expect(await register(coach)).toEqual([]);
    expect(await stored()).toBe(1);
  });

  it('turnaj v inom programe registráciu neblokuje', async () => {
    targetId = await createTarget(srv.data.programs.Program2);
    expect(await register(coach)).toEqual([]);
    expect(await stored()).toBe(1);
  });

  it('admin má výnimku', async () => {
    expect(await register(admin)).toEqual([]);
    expect(await stored()).toBe(1);
  });
});
