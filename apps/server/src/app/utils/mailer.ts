import { Body, SendEmailCommand, SendEmailCommandInput, SESClient } from '@aws-sdk/client-ses';
import { getAwsClientConfig } from './aws-config';
import { logger } from '@teams2/logger';
import { getAppSettings } from './settings';

const log = logger('teams2:mailer');

const sesClient = createSESClient();

function createSESClient() {
  return new SESClient(getAwsClientConfig());
}

interface SendEmailOptions {
  from?: string;
  to?: string | string[];
  bcc?: string | string[];
  cc?: string | string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
}

const createSendEmailCommand = (options: SendEmailOptions) => {
  const { to, bcc, cc, subject, text, html, from, replyTo } = options;

  if (!to) throw new Error('Missing "to" address.');
  if (!subject) throw new Error('Missing "subject".');
  if (!html && !text) throw new Error('Missing "html" or "text" body.');

  const body: Body = html
    ? { Html: { Charset: 'UTF-8', Data: html } }
    : { Text: { Charset: 'UTF-8', Data: text } };

  const params: SendEmailCommandInput = {
    Destination: {
      ToAddresses: typeof to === 'string' ? [to] : to,
      BccAddresses: typeof bcc === 'string' ? [bcc] : bcc,
      CcAddresses: typeof cc === 'string' ? [cc] : cc,
    },
    Message: {
      Body: body,
      Subject: {
        Charset: 'UTF-8',
        Data: subject,
      },
    },
    Source: from,
    ReplyToAddresses: typeof replyTo === 'string' ? [replyTo] : replyTo,
  };

  return new SendEmailCommand(params);
};

export async function sendEmail(options: SendEmailOptions) {
  const settings = await getAppSettings();
  const from = settings.emailFrom ?? undefined;
  const sendEmailCommand = createSendEmailCommand({ from, ...options });
  // bez obsahu – e-mail môže obsahovať odkaz na zmenu hesla (#299)
  const { to, cc, subject } = options;
  log.debug('Sending email. from=%o to=%o cc=%o subject=%s', from, to, cc, subject);
  return await sesClient.send(sendEmailCommand);
}
