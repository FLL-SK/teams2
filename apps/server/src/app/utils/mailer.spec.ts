import { SESClient } from '@aws-sdk/client-ses';
import debugLib from 'debug';
import { sendEmail } from './mailer';

vi.mock('./settings', () => ({ getAppSettings: vi.fn(async () => ({ emailFrom: 'od@test.sk' })) }));

// Regresia #299: s DEBUG sa logoval celý obsah e-mailu – aj odkaz na zmenu hesla
it('obsah e-mailu nie je v logu ani so zapnutým DEBUG', async () => {
  const send = vi.spyOn(SESClient.prototype, 'send').mockImplementation(async () => undefined);
  let output = '';
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    output += String(chunk);
    return true;
  });
  const enabled = debugLib.disable();
  debugLib.enable('teams2:mailer');
  try {
    await sendEmail({ to: 'komu@test.sk', subject: 'Zmena hesla', html: '<a>tajny-odkaz</a>' });
  } finally {
    debugLib.enable(enabled);
    vi.restoreAllMocks();
  }
  expect(send).toHaveBeenCalledTimes(1);
  expect(output).toContain('Zmena hesla');
  expect(output).not.toContain('tajny-odkaz');
});
