import { ObjectId } from 'mongodb';
import { fireAndForget } from '../utils/fire-and-forget';
import { DomainError, failureErrors } from '../utils/domain-error';
import { getServerConfig } from '../../server-config';
import { ApolloContext } from '../apollo/apollo-context';
import { InvoiceEmailOptions, InvoicingAPI } from './invoicingAPI';
import { InvoicingAPISuperfaktura } from './invoicingAPI-superfaktura';

import { logger } from '@teams2/logger';
import { File, RegistrationInput, RegistrationPayload } from '../_generated/graphql';
import { RegistrationMapper } from '../apollo/mappers';
import {
  NewRecord,
  EventData,
  eventRepository,
  InvoiceItemData,
  invoiceItemRepository,
  OrderData,
  PricelistEntryData,
  programRepository,
  RegistrationData,
  RegistrationDocument,
  registrationRepository,
  TeamData,
  teamRepository,
  userRepository,
} from '../models';
import { getAppSettings } from '../utils/settings';
import { createNote } from './note';
import {
  emailFoodItemChanged,
  emailTeamRegisteredForEvent,
  emailTeamRegisteredForProgram,
  emailTeamUnregisteredFromEvent,
  emailTeamUnregisteredFromProgram,
} from '../utils/emails';
import { appPath } from '@teams2/common';
import { QueryFilter } from 'mongoose';
import {
  checkEventRegistration,
  checkOtherEventRegistrations,
  checkProgramRegistration,
} from './registration-rules';

const logLib = logger('domain:Registration');

function createInvoicingAPI(): InvoicingAPI {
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

export async function createRegistrationNote(
  registrationId: ObjectId,
  text: string,
  createdBy: ObjectId,
) {
  return await createNote('registration', registrationId, text, createdBy);
}

export async function getRegistrationFiles(
  registrationId: ObjectId,
  ctx: ApolloContext,
): Promise<File[]> {
  const log = logLib.extend('getRegFiles');
  log.debug(`registrationId: ${registrationId}`);
  const registration = await registrationRepository.findById(registrationId).lean().exec();

  if (!registration) {
    return [];
  }

  let accessAllowed = ctx.userGuard.isAdmin();

  if (!accessAllowed && registration.confirmedOn && !registration.canceledOn) {
    accessAllowed = await ctx.userGuard.isCoach(registration.teamId);
    if (!accessAllowed) {
      log.debug(`not coach regid=${registrationId}`);
      return [];
    }
  }

  if (!accessAllowed) {
    log.debug(`not allowed regid=${registrationId}`);
    return [];
  }

  const pf = await ctx.dataSources.file.getProgramFiles(registration.programId, false);
  const ef = registration.eventId
    ? await ctx.dataSources.file.getEventFiles(registration.eventId, false)
    : [];
  const f = pf.concat(ef).sort((a, b) => a.name.localeCompare(b.name));

  log.debug(`returning ${f.length} files for registration ${registrationId}`);

  return f;
}

export async function cancelRegistration(
  id: ObjectId,
  ctx: ApolloContext,
): Promise<RegistrationPayload> {
  const { dataSources, userGuard } = ctx;
  const log = logLib.extend('cancelRegistration');
  const reg = await dataSources.registration.getRegistration(id);
  if (!reg) {
    // neexistuje alebo ju používateľ nesmie čítať (#289)
    return { errors: [{ code: 'not_authorized' }] };
  }

  // zrušiť môže admin, tréner tímu (iba nepotvrdenú registráciu), správca programu alebo turnaja
  const canCancel =
    userGuard.isAdmin() ||
    ((await userGuard.isCoach(reg.teamId)) && !reg.confirmedOn) ||
    (reg.programId && (await userGuard.isProgramManager(reg.programId))) ||
    (reg.eventId && (await userGuard.isEventManager(reg.eventId)));
  if (!canCancel) {
    log.debug('Not authorized to cancel registration %s', id);
    return { errors: [{ code: 'not_authorized' }] };
  }

  if (reg.canceledOn) {
    return { errors: [{ code: 'already_canceled', message: 'Registrácia už bola zrušená' }] };
  }

  // check if there are any event registrations linked to this program registration
  if (!reg.eventId && reg.programId) {
    const q: QueryFilter<RegistrationData> = {
      programId: reg.programId,
      teamId: reg.teamId,
      eventId: { $ne: null },
      canceledOn: null,
    };
    const ereg = await registrationRepository.find(q).lean().exec();
    if (ereg.length > 0) {
      log.debug('Cannot cancel program registration %s, linked event registrations exist', id);
      return {
        errors: [{ code: 'cannot_cancel', message: 'Existujú prepojené registrácie na turnaje' }],
      };
    }
  }

  const registration = await dataSources.registration.cancelRegistration(id);

  // email notifications
  if (registration.eventId) {
    fireAndForget(
      emailTeamUnregisteredFromEvent(registration.id),
      'emailTeamUnregisteredFromEvent',
    );
  } else {
    fireAndForget(
      emailTeamUnregisteredFromProgram(registration.id),
      'emailTeamUnregisteredFromProgram',
    );
  }

  return { registration };
}

export async function registerTeamToEvent(
  teamId: ObjectId,
  eventId: ObjectId,
  input: RegistrationInput,
  ctx: ApolloContext,
): Promise<RegistrationPayload> {
  const log = logLib.extend('registerTeam');
  log.info('Registering team %s to event %s', teamId, eventId);
  const { userGuard } = ctx;

  if (!userGuard.isAdmin() && !(await userGuard.isCoach(teamId))) {
    log.error('Not authorized to register');
    return { errors: [{ code: 'not_authorized' }] };
  }

  let registration: RegistrationData;
  try {
    // register team to event
    registration = await createEventRegistration(eventId, teamId, input, ctx);
  } catch (e) {
    return { errors: failureErrors('registration_failed', e, log) };
  }

  try {
    // copy invoice items to registration
    await copyInvoiceItemsToRegistration(registration);
  } catch (e) {
    log.error('Failed to copy invoice items to registration %s', registration._id);
    return { errors: failureErrors('registration_failed_to_copy_items', e, log) };
  }

  // e-mailové notifikácie – chyby odoslania zachytí a zaloguje fireAndForget
  fireAndForget(emailTeamRegisteredForEvent(registration._id), 'emailTeamRegisteredForEvent');

  return { registration: RegistrationMapper.toRegistration(registration) };
}

export async function registerTeamToProgram(
  teamId: ObjectId,
  programId: ObjectId,
  input: RegistrationInput,
  ctx: ApolloContext,
): Promise<RegistrationPayload> {
  const log = logLib.extend('registerTeam');
  log.info('Registering team %s to program %s', teamId, programId);
  const { userGuard } = ctx;

  if (!userGuard.isAdmin() && !(await userGuard.isCoach(teamId))) {
    log.error('Not authorized to register');
    return { errors: [{ code: 'not_authorized' }] };
  }

  let registration: RegistrationData;
  try {
    // register team to event
    registration = await createProgramRegistration(programId, teamId, input, ctx);
  } catch (e) {
    return { errors: failureErrors('registration_failed', e, log) };
  }

  try {
    // copy invoice items to registration
    await copyInvoiceItemsToRegistration(registration);
  } catch (e) {
    log.error('Failed to copy invoice items to registration %s', registration._id);
    return { errors: failureErrors('registration_failed_to_copy_items', e, log) };
  }

  // e-mailové notifikácie – chyby odoslania zachytí a zaloguje fireAndForget
  fireAndForget(emailTeamRegisteredForProgram(registration._id), 'emailTeamRegisteredForProgram');

  return { registration: RegistrationMapper.toRegistration(registration) };
}

async function copyInvoiceItemsToRegistration(reg: RegistrationData) {
  const q: Partial<InvoiceItemData> = {};
  if (reg.eventId) {
    q.eventId = reg.eventId;
  }
  if (reg.programId) {
    q.programId = reg.programId;
  }

  const items = await invoiceItemRepository.find(q).lean().exec();

  for (const item of items) {
    const ri: NewRecord<InvoiceItemData> = {
      registrationId: reg._id,
      lineNo: item.lineNo,
      text: item.text,
      note: item.note,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    };
    await invoiceItemRepository.create(ri);
  }
}

/** ostatné turnaje programu, na ktoré má tím nezrušenú registráciu (aj nepotvrdenú) */
async function findOtherRegisteredEvents(
  event: Pick<EventData, '_id' | 'programId'>,
  teamId: ObjectId,
): Promise<EventData[]> {
  const eventIds = await registrationRepository
    .distinct('eventId', {
      teamId,
      programId: event.programId,
      eventId: { $nin: [null, event._id] },
      canceledOn: null,
    })
    .exec();
  return eventRepository
    .find({ _id: { $in: eventIds } })
    .lean()
    .exec();
}

/** adresy, ktoré registrácia preberá z tímu – bez nich sa nedá vystaviť faktúra ani poslať materiál */
function getTeamAddresses(team: TeamData): Pick<RegistrationData, 'billTo' | 'shipTo'> {
  if (!team.billTo || !team.shipTo) {
    throw new DomainError('team_addresses_missing');
  }
  return { billTo: team.billTo, shipTo: team.shipTo };
}

export async function createEventRegistration(
  eventId: ObjectId,
  teamId: ObjectId,
  input: RegistrationInput,
  ctx: ApolloContext,
): Promise<RegistrationData> {
  const log = logLib.extend('createEventRegistration');
  await ctx.userGuard.require('Create event registration', ctx.userGuard.isAdmin(), () =>
    ctx.userGuard.isCoach(teamId),
  );

  // tím už má aktívnu registráciu na turnaj – potvrdenú aj nepotvrdenú (#287);
  // groupRegistrations bez onlyUnconfirmed započítaval iba potvrdené registrácie
  if (await registrationRepository.exists({ eventId, teamId, canceledOn: null })) {
    throw new DomainError('team_already_registered');
  }

  const event = await eventRepository.findById(eventId).exec();
  if (!event) {
    throw new DomainError('event_not_found');
  }
  // kapacita podľa aktívnych registrácií (aj nepotvrdených) – rovnako ako počet v klientovi
  const activeRegistrations = await registrationRepository
    .countDocuments({ eventId, canceledOn: null })
    .exec();
  // termín, pozvánky, kapacita, zmazaný/archivovaný turnaj – predtým kontroloval iba klient (#283)
  const isAdmin = ctx.userGuard.isAdmin();
  const ruleError =
    checkEventRegistration(event, teamId, activeRegistrations, { isAdmin }) ??
    // iba jeden neodohraný turnaj v programe (#241)
    checkOtherEventRegistrations(await findOtherRegisteredEvents(event, teamId), { isAdmin });
  if (ruleError) {
    log.warn('Event registration rejected teamId=%s eventId=%s %s', teamId, eventId, ruleError);
    throw new DomainError(ruleError);
  }

  const team = await teamRepository.findById(teamId).exec();
  if (!team) {
    throw new DomainError('team_not_found');
  }

  const newReg: NewRecord<RegistrationData> = {
    programId: event.programId,
    eventId,
    teamId,
    createdOn: new Date(),
    createdBy: ctx.user._id,
    ...getTeamAddresses(team),
    type: input.type ?? 'NORMAL',
    teamsImpacted: 0,
    setCount: 0,
  };

  const registration = new registrationRepository(newReg);
  await registration.save();
  return registration;
}

export async function createProgramRegistration(
  programId: ObjectId,
  teamId: ObjectId,
  input: RegistrationInput,
  ctx: ApolloContext,
): Promise<RegistrationData> {
  const log = logLib.extend('createProgramRegistration');
  await ctx.userGuard.require('Create program registration', ctx.userGuard.isAdmin(), () =>
    ctx.userGuard.isCoach(teamId),
  );

  // tím už má aktívnu registráciu do programu – potvrdenú aj nepotvrdenú (#287)
  if (await registrationRepository.exists({ programId, teamId, eventId: null, canceledOn: null })) {
    throw new DomainError('team_already_registered');
  }

  const program = await programRepository.findById(programId).exec();
  const activeRegistrations = program
    ? await registrationRepository
        .countDocuments({ programId, eventId: null, canceledOn: null })
        .exec()
    : 0;
  // aktívny program, povolený typ registrácie, kapacita (#283)
  const ruleError = checkProgramRegistration(program, input.type, activeRegistrations, {
    isAdmin: ctx.userGuard.isAdmin(),
  });
  if (ruleError) {
    log.warn(
      'Program registration rejected teamId=%s programId=%s %s',
      teamId,
      programId,
      ruleError,
    );
    throw new DomainError(ruleError);
  }

  const team = await teamRepository.findById(teamId).exec();
  if (!team) {
    throw new DomainError('team_not_found');
  }

  const newReg: NewRecord<RegistrationData> = {
    programId: programId,
    teamId,
    createdOn: new Date(),
    createdBy: ctx.user._id,
    ...getTeamAddresses(team),
    type: input.type ?? 'NORMAL',
    teamsImpacted: 1,
    setCount: 1,
  };

  if (input.type === 'CLASS_PACK') {
    if (input.setCount == null || input.impactedTeamCount == null) {
      throw new DomainError('wrong_input');
    }
    newReg.setCount = input.setCount;
    newReg.childrenImpacted = input.impactedChildrenCount;
    newReg.teamsImpacted = input.impactedTeamCount;
  }

  const registration = new registrationRepository(newReg);
  await registration.save();
  return registration;
}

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
