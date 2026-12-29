import { ObjectId } from 'mongodb';
import { appPath } from '@teams2/common';
import { logger } from '@teams2/logger';
import { getServerConfig } from '../../server-config';
import { RegistrationPayload } from '../_generated/graphql';
import { ApolloContext } from '../apollo/apollo-context';
import { RegistrationMapper } from '../apollo/mappers';
import {
  eventRepository,
  OrderData,
  PricelistEntryData,
  programRepository,
  RegistrationData,
  RegistrationDocument,
  registrationRepository,
  teamRepository,
  userRepository,
} from '../models';
import { emailFoodItemChanged } from '../utils/emails';
import { fireAndForget } from '../utils/fire-and-forget';
import { getAppSettings } from '../utils/settings';
import { InvoiceEmailOptions } from './invoicingAPI';
import { createRegistrationNote } from './registration';
import { createInvoicingAPI } from './registration-invoice';

const logLib = logger('domain:FoodOrder');

export async function issueFoodInvoice(registrationId: ObjectId): Promise<RegistrationPayload> {
  const log = logLib.extend('issueFoodInv');
  log.debug(`registrationId: ${registrationId}`);

  const settings = await getAppSettings();
  const reg = await registrationRepository.findById(registrationId).lean().exec();
  if (!reg) {
    return { errors: [{ code: 'registration_not_found' }] };
  }
  if (!reg.foodOrder) {
    return { errors: [{ code: 'food_order_not_found' }] };
  }
  const items = reg.foodOrder.items.map((i) => ({
    text: i.name,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
  }));

  const team = await teamRepository.findById(reg.teamId).lean().exec();
  if (!team) {
    return { errors: [{ code: 'team_not_found' }] };
  }

  // create invoice
  const api = createInvoicingAPI();
  const invoicePost = api.constructInvoice(
    `Stravovanie tímu ${team.name}`,
    reg.foodOrder.billTo,
    undefined,
    items,
    'Stravné pre tím ' + team.name,
    { email: settings.billingEmail },
  );

  // post invoice
  const result = await api.postInvoice(invoicePost);
  log.debug(`invoice posted: %o`, result);

  if (result.status === 'error') {
    log.error(`invoice post error: %s`, result.error);
    return {
      registration: RegistrationMapper.toRegistration(reg),
      errors: [{ code: 'food_invoice_post_error', message: result.error }],
    };
  }

  // update registration
  const u = {
    'foodOrder.invoicedOn': new Date(),
    'foodOrder.invoiceRef': result.id,
  };

  const nr = await registrationRepository.findOneAndUpdate({ _id: registrationId }, u, {
    returnDocument: 'after',
  });
  return { registration: RegistrationMapper.toRegistration(nr) };
}

export async function emailFoodInvoice(
  id: ObjectId,
  ctx: ApolloContext,
): Promise<RegistrationPayload> {
  const { dataSources } = ctx;
  const log = logLib.extend('emailFoodInv');
  log.debug(`id: ${id}`);

  const registration = await registrationRepository.findById(id).lean().exec();
  if (!registration) {
    log.error('registration not found %s', id);
    return { errors: [{ code: 'registration_not_found' }] };
  }
  // rovnako ako vystavenie faktúr za jedlo (issueFoodInvoices) – #280
  await ctx.userGuard.require(
    'Email food invoice',
    ctx.userGuard.isAdmin(),
    () => ctx.userGuard.isEventManager(registration.eventId),
    () => ctx.userGuard.isProgramManagerForEvent(registration.eventId),
  );
  if (!registration.foodOrder?.invoiceRef) {
    log.error('food order invoice not found %s', id);
    return { errors: [{ code: 'food_invoice_not_found' }] };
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
    id: registration.foodOrder.invoiceRef,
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
    return { errors: [{ code: 'food_invoice_email_error', message: result.error }] };
  }

  const text = `Faktúra za stravovanie odoslaná.  \n1. platiteľ: ${
    registration.billTo.email || '-'
  }  \n2. tréner: ${coachEmails.join(', ')}  `;

  await createRegistrationNote(id, text, ctx.user._id);

  const ni = await registrationRepository.findOneAndUpdate(
    { _id: id },
    { 'foodOrder.sentOn': new Date() },
    { returnDocument: 'after' },
  );

  return { registration: RegistrationMapper.toRegistration(ni) };
}

export async function modifyFoodOrderItem(
  reg: RegistrationDocument,
  changes: PricelistEntryData,
  changedBy: ObjectId,
) {
  const log = logLib.extend('modifyFoodOrderItem');
  log.info('Modifying registration %s, changes=%o', reg._id, changes);

  if (!reg.foodOrder) {
    log.error('Food order not found in registration %s', reg._id);
    return { errors: [{ code: 'food_order_not_found' }] };
  }

  const item = reg.foodOrder.items.find((i) => i.productId.equals(changes._id));

  if (!item) {
    log.error('Food item not found in food order %s', changes._id);
    return { errors: [{ code: 'food_item_not_found' }] };
  }

  const oldItem: OrderData['items'][0] = {
    _id: item._id,
    productId: item.productId,
    name: item.name,
    unitPrice: item.unitPrice,
    price: item.price,
    quantity: item.quantity,
  };

  log.info('Modifying food item %o', oldItem._id, oldItem.name);

  item.unitPrice = changes.up;
  item.price = Math.round(item.quantity * item.unitPrice * 100) / 100;
  item.name = changes.n;

  await reg.save();

  fireAndForget(notifyFoodItemChanged(reg, oldItem, item, changedBy), 'notifyFoodItemChanged');
}

export async function notifyFoodItemChanged(
  registration: RegistrationData,
  oldItem: OrderData['items'][0],
  changes: Omit<OrderData['items'][0], '_id'>,
  changedBy: ObjectId,
): Promise<void> {
  const log = logLib.extend('notifyFoodItemChanged');
  log.debug(`id: ${registration._id}`);

  const team = await teamRepository.findById(registration.teamId).lean().exec();
  const coachEmails = (await userRepository.find({ _id: { $in: team?.coachesIds ?? [] } })).map(
    (c) => c.username,
  );
  const event = await eventRepository.findById(registration.eventId).lean().exec();
  const program = await programRepository.findById(registration.programId).lean().exec();

  log.debug('going to send emails to=%s cc=%o', registration.billTo.email, coachEmails);

  const regUrl =
    getServerConfig().clientAppRootUrl + appPath.registration(registration._id.toHexString());

  fireAndForget(
    emailFoodItemChanged({
      emails: coachEmails,
      eventName: event?.name ?? '',
      programName: program?.name ?? '',
      oldItem,
      changes,
      regUrl,
    }),
    'emailFoodItemChanged',
  );

  const text = `Položka objednávky jedla zmenená usporiadateľom.  \n1. stará: ${
    oldItem.name
  }, ${oldItem.unitPrice} EUR  \n2. nová: ${changes.name}, ${changes.unitPrice} EUR  `;

  await createRegistrationNote(registration._id, text, changedBy);
}
