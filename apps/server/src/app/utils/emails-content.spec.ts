const { sendEmail, records } = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_options: { to: string; subject: string; html: string }) => undefined),
  records: new Map<string, unknown>(),
}));
vi.mock('./mailer', () => ({ sendEmail }));
vi.mock('./messages', () => ({
  msgFromTemplate: async (title: string, text: string) => `[${title}]\n${text}`,
  msgPasswordReset: async (email: string, token: string) => `reset ${email} ${token}`,
}));
vi.mock('./settings', () => ({ getAppSettings: async () => ({ sysEmail: 'admin@test.sk' }) }));
vi.mock('../models', () => {
  const query = (result: () => unknown) => ({ lean: () => ({ exec: async () => result() }) });
  const repository = {
    findById: (id: unknown) => query(() => records.get(String(id)) ?? null),
    find: (q: { _id: { $in: unknown[] } }) =>
      query(() => q._id.$in.map((id) => records.get(String(id)))),
  };
  return {
    eventRepository: repository,
    programRepository: repository,
    registrationRepository: repository,
    teamRepository: repository,
    userRepository: repository,
  };
});

import { ObjectId } from 'mongodb';
import type { RegistrationData } from '../models';
import * as emails from './emails';

const oid = (n: number) => new ObjectId(String(n).padStart(24, '0'));
const user = (n: number, name: string) => ({
  _id: oid(n),
  username: `${name}@test.sk`,
  firstName: name,
  lastName: 'Test',
});
const [coach, eventManager, programManager] = [
  user(1, 'trener'),
  user(2, 'spravca-turnaja'),
  user(3, 'spravca-programu'),
];
const team = { _id: oid(10), name: 'Tím 1', coachesIds: [coach._id] };
const event = { _id: oid(11), name: 'Turnaj BA', managersIds: [eventManager._id] };
const program = { _id: oid(12), name: 'FLL', managersIds: [programManager._id] };
const item = {
  _id: oid(20),
  productId: oid(21),
  name: 'Obed',
  quantity: 2,
  unitPrice: 4,
  price: 8,
};
const registration = {
  _id: oid(13),
  teamId: team._id,
  eventId: event._id,
  programId: program._id,
  canceledBy: coach._id,
  foodOrder: { items: [item, { ...item, name: 'Večera' }], note: 'bez lepku' },
} as unknown as RegistrationData;

const change = {
  emails: ['a@test.sk', 'b@test.sk'],
  teamName: 'Tím 1',
  eventName: 'Turnaj BA',
  programName: 'FLL',
  eventUrl: 'https://tms.test/event/1',
  change: 'Nový dátum',
  changeTitle: 'dátum',
};

// Príjemcovia a texty všetkých e-mailov – zafixované pred refaktoringom #299
describe('príjemcovia a texty e-mailov (#299)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('APP_CLIENT_ROOT_URL', 'https://tms.test');
    for (const r of [coach, eventManager, programManager, team, event, program, registration]) {
      records.set(r._id.toString(), r);
    }
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each<[string, () => unknown]>([
    ['emailPasswordReset', () => emails.emailPasswordReset('a@test.sk', 'token')],
    ['emailUserSignupToUser', () => emails.emailUserSignupToUser('a@test.sk')],
    ['emailUserSignupToAdmin', () => emails.emailUserSignupToAdmin('a@test.sk')],
    ['emailEventChangedToCoach', () => emails.emailEventChangedToCoach(change)],
    ['emailEventChangedToEventManagers', () => emails.emailEventChangedToEventManagers(change)],
    [
      'emailEventChangedToEventManagers bez zmeny',
      () =>
        emails.emailEventChangedToEventManagers({
          ...change,
          change: undefined,
          changeTitle: undefined,
        }),
    ],
    [
      'emailFoodItemChanged',
      () =>
        emails.emailFoodItemChanged({
          ...change,
          oldItem: item,
          changes: { ...item, name: 'Obed XL', unitPrice: 5 },
          regUrl: 'https://tms.test/registration/1',
        }),
    ],
    ['emailEventManagerAdded', () => emails.emailEventManagerAdded(event._id, coach._id)],
    ['emailProgramManagerAdded', () => emails.emailProgramManagerAdded(program._id, coach._id)],
    ['emailUserAcceptedGdprToAdmin', () => emails.emailUserAcceptedGdprToAdmin('a@test.sk')],
    ['emailUserRejectedGdprToAdmin', () => emails.emailUserRejectedGdprToAdmin('a@test.sk')],
    [
      'emailTeamSizeConfirmed',
      () => emails.emailTeamSizeConfirmed(registration._id, event._id, team._id, 'x@test.sk'),
    ],
    ['emailFoodOrderUpdated', () => emails.emailFoodOrderUpdated(registration, 'x@test.sk')],
    ['emailFoodOrderRemoved', () => emails.emailFoodOrderRemoved(registration, 'x@test.sk')],
    [
      'emailEventRegistrationConfirmed',
      () =>
        emails.emailEventRegistrationConfirmed(registration._id, event._id, team._id, 'x@test.sk'),
    ],
    [
      'emailProgramRegistrationConfirmed',
      () =>
        emails.emailProgramRegistrationConfirmed(
          registration._id,
          program._id,
          team._id,
          'x@test.sk',
        ),
    ],
    ['emailTeamRegisteredForEvent', () => emails.emailTeamRegisteredForEvent(registration._id)],
    ['emailTeamRegisteredForProgram', () => emails.emailTeamRegisteredForProgram(registration._id)],
    [
      'emailTeamUnregisteredFromEvent',
      () => emails.emailTeamUnregisteredFromEvent(registration._id),
    ],
    [
      'emailTeamUnregisteredFromProgram',
      () => emails.emailTeamUnregisteredFromProgram(registration._id),
    ],
    [
      'emailUsernameChanged',
      () => emails.emailUsernameChanged('stary@test.sk', 'novy@test.sk', 'x@test.sk', coach._id),
    ],
  ])('%s', async (_name, send) => {
    await send();
    await new Promise((r) => setTimeout(r, 5));
    const sent = sendEmail.mock.calls.map(([m]) => `${m.to} | ${m.subject}\n${m.html}`).sort();
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.join('\n----\n')).toMatchSnapshot();
  });
});
