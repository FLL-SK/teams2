import { ObjectId } from 'mongodb';
import { ApolloContext } from '../apollo-context';
import { createByIdLoader } from './_base.datasource';
import {
  EventDataSource,
  ProgramDataSource,
  RegistrationDataSource,
  TagDataSource,
  TeamDataSource,
  UserDataSource,
} from './index';

const { userFind } = vi.hoisted(() => ({ userFind: vi.fn() }));

vi.mock('../../models', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../models')>();
  return {
    ...original,
    userRepository: { ...original.userRepository, find: userFind },
  };
});

const context = { userGuard: {} } as unknown as ApolloContext;

// Regresia #276: BaseDataSource volá _initialize() v konštruktore. Pri sémantike
// "define" pre class fields (useDefineForClassFields, predvolené pre target >= ES2022)
// by deklarácia `private loader` v podtriede prepísala loader na undefined.
describe('BaseDataSource – DataLoadery inicializované v _initialize()', () => {
  it.each([
    ['EventDataSource', EventDataSource],
    ['ProgramDataSource', ProgramDataSource],
    ['RegistrationDataSource', RegistrationDataSource],
    ['TagDataSource', TagDataSource],
    ['TeamDataSource', TeamDataSource],
    ['UserDataSource', UserDataSource],
  ])('%s má po vytvorení nastavený loader', (_name, DataSource) => {
    const ds = new DataSource({ context }) as unknown as { loader?: { load: unknown } };
    expect(ds.loader).toBeDefined();
    expect(typeof ds.loader?.load).toBe('function');
  });

  it('UserDataSource.getUser načíta používateľa cez DataLoader', async () => {
    const id = new ObjectId();
    userFind.mockReturnValue({
      exec: async () => [
        { _id: id, username: 'user@example.com', firstName: 'Ján', lastName: 'Test' },
      ],
    });

    // používateľ smie vidieť kontakt (napr. sám seba) – inak by getUser skryl e-mail (#289)
    const ds = new UserDataSource({
      context: { userGuard: { canReadUserContact: async () => true } } as unknown as ApolloContext,
    });
    const user = await ds.getUser(id);

    expect(userFind).toHaveBeenCalledTimes(1);
    expect(user).toMatchObject({ id, username: 'user@example.com' });
  });
});

describe('createByIdLoader (#299)', () => {
  it('načíta záznamy jedným dotazom a vráti ich v poradí ID, chýbajúci ako null', async () => {
    const [a, b, missing] = [new ObjectId(), new ObjectId(), new ObjectId()];
    const find = vi.fn(() => ({
      exec: async () => [
        { _id: b, name: 'B' },
        { _id: a, name: 'A' },
      ],
    }));
    const mapper = vi.fn((r: { name: string }) => r.name.toLowerCase());
    const loader = createByIdLoader<{ _id: ObjectId; name: string }, string>(
      { find } as unknown as Parameters<
        typeof createByIdLoader<{ _id: ObjectId; name: string }, string>
      >[0],
      mapper,
    );

    const ids = [a, missing, b].map((id) => id.toString());
    expect(await Promise.all(ids.map((id) => loader.load(id)))).toEqual(['a', null, 'b']);
    expect(find).toHaveBeenCalledTimes(1);
    expect(find).toHaveBeenCalledWith({ _id: { $in: ids } });
    expect(mapper).toHaveBeenCalledTimes(2);
  });
});
