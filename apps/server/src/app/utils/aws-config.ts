import { getServerConfig } from '../../server-config';

/**
 * Spoločná konfigurácia AWS klientov (SES, S3). Chýbajúce kľúče ostanú prázdne, aby volanie AWS
 * zlyhalo – bez `credentials` by SDK použilo iné prihlasovacie údaje dostupné na počítači. #296
 */
export function getAwsClientConfig() {
  const { region, accessKeyId, secretAccessKey } = getServerConfig().aws;
  return {
    region,
    credentials: { accessKeyId: accessKeyId ?? '', secretAccessKey: secretAccessKey ?? '' },
  };
}
