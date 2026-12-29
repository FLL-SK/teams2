import { ObjectId } from 'mongodb';
import { ApolloContext } from '../apollo-context';
import { UserGuard } from '../../utils/user-guard';

const { registrationById, fileDelete, deleteFileFromBucket } = vi.hoisted(() => ({
  registrationById: vi.fn(),
  fileDelete: vi.fn(),
  deleteFileFromBucket: vi.fn(),
}));

vi.mock('../../utils/mailer', () => ({ sendEmail: vi.fn(async () => undefined) }));
vi.mock('../../utils/aws-s3', () => ({ deleteFileFromBucket, getSignedUrlForUpload: vi.fn() }));
vi.mock('../../models', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../models')>();
  return {
    ...original,
    registrationRepository: { findById: registrationById },
    fileRepository: { findByIdAndDelete: fileDelete },
  };
});

import { FileDataSource } from './file.datasource';
import { RegistrationDataSource } from './registration.datasource';
import { TeamDataSource } from './team.datasource';

const admin = { _id: new ObjectId(), username: 'admin@example.com', isAdmin: true };
const context = (user: typeof admin | null) =>
  ({ user, userGuard: new UserGuard(user as never) }) as unknown as ApolloContext;

describe('chýbajúce záznamy v datasources (#296)', () => {
  const id = new ObjectId();

  beforeEach(() => vi.clearAllMocks());

  it('úprava neexistujúcej registrácie skončí zrozumiteľnou chybou', async () => {
    registrationById.mockReturnValue({ exec: async (): Promise<unknown> => null });
    const ds = new RegistrationDataSource({ context: context(admin) });
    const size = { girlCount: 1, boyCount: 1, coachCount: 1 };

    await expect(ds.cancelRegistration(id)).rejects.toThrow('Registrácia nenájdená');
    await expect(ds.setTeamSize(id, size)).rejects.toThrow('Registrácia nenájdená');
    await expect(ds.setConfirmedOn(id, new Date())).rejects.toThrow('Registrácia nenájdená');
  });

  it('odstránenie neexistujúceho súboru nevolá S3', async () => {
    fileDelete.mockReturnValue({ lean: () => ({ exec: async (): Promise<unknown> => null }) });
    const ds = new FileDataSource({ context: context(admin) });

    await expect(ds.removeFile(id)).rejects.toThrow('Súbor nenájdený');
    expect(deleteFileFromBucket).not.toHaveBeenCalled();
  });

  it('vytvorenie tímu bez prihláseného používateľa skončí chybou oprávnenia', async () => {
    const ds = new TeamDataSource({ context: context(null) });
    const input = { name: 'Tím', orgName: 'Škola', street: 'Ul. 1', city: 'BA', zip: '81101' };

    await expect(ds.createTeam(input)).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });
  });
});
