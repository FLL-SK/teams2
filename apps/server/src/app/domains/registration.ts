import { ObjectId } from 'mongodb';
import { fireAndForget } from '../utils/fire-and-forget';
import { DomainError, failureErrors } from '../utils/domain-error';
import { ApolloContext } from '../apollo/apollo-context';

import { logger } from '@teams2/logger';
import { File, RegistrationInput, RegistrationPayload } from '../_generated/graphql';
import { RegistrationMapper } from '../apollo/mappers';
import {
  NewRecord,
  EventData,
  eventRepository,
  InvoiceItemData,
  invoiceItemRepository,
  programRepository,
  RegistrationData,
  registrationRepository,
  TeamData,
  teamRepository,
} from '../models';
import { createNote } from './note';
import {
  emailTeamRegisteredForEvent,
  emailTeamRegisteredForProgram,
  emailTeamUnregisteredFromEvent,
  emailTeamUnregisteredFromProgram,
} from '../utils/emails';
import { QueryFilter } from 'mongoose';
import { findEventFees } from './event-fees';
import {
  checkEventRegistration,
  checkOtherEventRegistrations,
  checkProgramRegistration,
} from './registration-rules';

const logLib = logger('domain:Registration');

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

/** poplatky, ktoré platia pre registráciu na turnaj alebo do programu */
async function findRegistrationFees(
  reg: Pick<RegistrationData, 'eventId' | 'programId'>,
): Promise<InvoiceItemData[]> {
  if (!reg.eventId) {
    return invoiceItemRepository.find({ programId: reg.programId }).lean().exec();
  }
  const event = await eventRepository.findById(reg.eventId).lean().exec();
  return event ? findEventFees(event) : [];
}

async function copyInvoiceItemsToRegistration(reg: RegistrationData) {
  const items = await findRegistrationFees(reg);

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

/**
 * Adresy registrácie na turnaj bez poplatkov (#339) – fakturačné údaje sa pri nej nevyžadujú.
 * Registrácia ich však musí mať (predvyplnenie objednávky jedla), preto chýbajúce doplní adresa tímu.
 */
function getTeamAddressesOrDefault(team: TeamData): Pick<RegistrationData, 'billTo' | 'shipTo'> {
  const billTo = team.billTo ?? team.address;
  return { billTo, shipTo: team.shipTo ?? billTo };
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

  const hasFees = (await findEventFees(event)).length > 0;

  const newReg: NewRecord<RegistrationData> = {
    programId: event.programId,
    eventId,
    teamId,
    createdOn: new Date(),
    createdBy: ctx.user._id,
    ...(hasFees ? getTeamAddresses(team) : getTeamAddressesOrDefault(team)),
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
