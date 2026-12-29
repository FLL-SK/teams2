import { getAwsClientConfig } from './aws-config';

describe('getAwsClientConfig (#296)', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('použije hodnoty z prostredia', () => {
    vi.stubEnv('AWS_REGION', 'eu-central-1');
    vi.stubEnv('AWS_ACCESS_KEY_ID', 'id');
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'tajne');
    expect(getAwsClientConfig()).toEqual({
      region: 'eu-central-1',
      credentials: { accessKeyId: 'id', secretAccessKey: 'tajne' },
    });
  });

  it('bez kľúčov nevynechá credentials – SDK nesmie použiť iné údaje z počítača', () => {
    vi.stubEnv('AWS_ACCESS_KEY_ID', undefined);
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', undefined);
    expect(getAwsClientConfig().credentials).toEqual({ accessKeyId: '', secretAccessKey: '' });
  });
});
