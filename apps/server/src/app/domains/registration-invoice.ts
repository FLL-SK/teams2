import { ObjectId } from 'mongodb';
import { logger } from '@teams2/logger';
import { getServerConfig } from '../../server-config';
import { RegistrationPayload } from '../_generated/graphql';
import { ApolloContext } from '../apollo/apollo-context';
import { RegistrationMapper } from '../apollo/mappers';
import { invoiceItemRepository, registrationRepository, teamRepository } from '../models';
import { getAppSettings } from '../utils/settings';
import { InvoiceEmailOptions, InvoicingAPI } from './invoicingAPI';
import { InvoicingAPISuperfaktura } from './invoicingAPI-superfaktura';
import { createRegistrationNote } from './registration';

const logLib = logger('domain:RegInvoice');

export function createInvoicingAPI(): InvoicingAPI {
  const { type } = getServerConfig().invoicing;
  if (type === 'superfaktura') {
    return new InvoicingAPISuperfaktura();
  }
  throw new Error(`Neznámy fakturačný systém ${type}.`);
}

export async function createRegistrationInvoice(
  registrationId: ObjectId,
  ctx: ApolloContext,
): Promise<RegistrationPayload> {
  // pred odoslaním faktúry do SuperFaktúry – predtým sa oprávnenie overilo až po vytvorení faktúry (#280)
  await ctx.userGuard.require('Create registration invoice', ctx.userGuard.isAdmin());
  const { dataSources } = ctx;
  const log = logLib.extend('createRegInv');
  log.debug(`registrationId: ${registrationId}`);

  const settings = await getAppSettings();
  const reg = await registrationRepository.findById(registrationId).lean().exec();
  if (!reg) {
    return { errors: [{ code: 'registration_not_found' }] };
  }
  const items = await invoiceItemRepository.find({ registrationId }).lean().exec();

  const team = await teamRepository.findById(reg.teamId).lean().exec();
  if (!team) {
    return { errors: [{ code: 'team_not_found' }] };
  }

  // create invoice
  const api = createInvoicingAPI();
  const invoicePost = api.constructInvoice(
    `Registrácia tímu ${team.name}`,
    reg.billTo,
    reg.shipTo,
    items,
    `Registrácia tímu ${team.name}`,
    { email: settings.billingEmail },
  );

  // post invoice
  const result = await api.postInvoice(invoicePost);
  log.debug(`invoice posted: %o`, result);

  if (result.status === 'error') {
    log.error(`invoice post error: %s`, result.error);
    return { errors: [{ code: 'registration_invoice_post_error', message: result.error }] };
  }

  // update registration
  const r = await dataSources.registration.setInvoicedOn(
    reg._id,
    new Date(result.createdOn),
    result.id,
  );
  return { registration: r };
}

export async function emailRegistrationInvoice(
  id: ObjectId,
  ctx: ApolloContext,
): Promise<RegistrationPayload> {
  await ctx.userGuard.require('Email registration invoice', ctx.userGuard.isAdmin()); // #280
  const { dataSources } = ctx;
  const log = logLib.extend('emailInv');
  log.debug(`id: ${id}`);

  const registration = await registrationRepository.findById(id).lean().exec();
  if (!registration) {
    return { errors: [{ code: 'registration_not_found' }] };
  }
  if (!registration.invoiceRef) {
    return { errors: [{ code: 'registration_invoice_not_found' }] };
  }
  const team = await teamRepository.findById(registration.teamId).lean().exec();
  if (!team) {
    return { errors: [{ code: 'team_not_found' }] };
  }
  const coachEmails = (await dataSources.team.getTeamCoaches(registration.teamId)).map(
    (c) => c.username,
  );

  // invoices will be sent bcc to organization's billing email
  const billingEmail = (await getAppSettings())?.billingEmail ?? '';

  const api = createInvoicingAPI();

  log.debug('going to send emails to=%s cc=%o', registration.billTo.email, coachEmails);

  const o: InvoiceEmailOptions = {
    id: registration.invoiceRef,
    to: registration.billTo.email ?? '',
    cc: coachEmails.filter((e) => e !== registration.billTo.email),
    subject: `Faktura ${team.name}`,
  };
  if (billingEmail) {
    o.bcc = [billingEmail];
  }

  const result = await api.emailInvoice(o);
  log.debug(`invoice email sent: %o`, result);

  if (result.status === 'error') {
    log.error(`invoice email error: %s`, result.error);
    return { errors: [{ code: 'registration_invoice_email_error', message: result.error }] };
  }

  const text = `Faktúra odoslaná.  \n1. platiteľ: ${
    registration.billTo.email || '-'
  }  \n2. tréner: ${coachEmails.join(', ')}  `;

  await createRegistrationNote(id, text, ctx.user._id);

  const ni = await registrationRepository.findOneAndUpdate(
    { _id: id },
    { invoiceSentOn: new Date() },
    { returnDocument: 'after' },
  );

  return { registration: RegistrationMapper.toRegistration(ni) };
}
