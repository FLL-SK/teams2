import { ObjectId } from 'mongodb';
import { initApolloContext } from './init-apollo-context';

const { findActiveByUsername } = vi.hoisted(() => ({ findActiveByUsername: vi.fn() }));

vi.mock('../utils/mailer', () => ({ sendEmail: vi.fn(async () => undefined) }));
vi.mock('../models', async (importOriginal) => {
  const original = await importOriginal<typeof import('../models')>();
  return { ...original, userRepository: { findActiveByUsername } };
});

const init = (user?: { username: string }) => initApolloContext({ req: { user } } as never);
const REJECTED = { extensions: { code: 'FORBIDDEN', http: { status: 401 } } };

describe('initApolloContext (#296)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('bez prihláseného používateľa požiadavku odmietne', async () => {
    await expect(init()).rejects.toMatchObject(REJECTED);
    expect(findActiveByUsername).not.toHaveBeenCalled();
  });

  it('odmietne používateľa, ktorý už v databáze nie je', async () => {
    findActiveByUsername.mockResolvedValue(null);
    await expect(init({ username: 'a@example.com' })).rejects.toMatchObject(REJECTED);
  });

  it('datasources majú prístup k používateľovi aj k ostatným datasources', async () => {
    const user = { _id: new ObjectId(), username: 'a@example.com' };
    findActiveByUsername.mockResolvedValue({ ...user, toObject: () => user });
    const context = await init({ username: user.username });
    expect(context.user).toEqual(user);
    expect(context.dataSources.team['context'].dataSources).toBe(context.dataSources);
  });
});
