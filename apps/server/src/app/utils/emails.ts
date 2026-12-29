import { appPath } from '@teams2/common';
import { ObjectId } from 'mongodb';
import { getServerConfig } from '../../server-config';
import {
  eventRepository,
  OrderData,
  programRepository,
  RegistrationData,
  registrationRepository,
  teamRepository,
  userRepository,
} from '../models';
import { msgFromTemplate, msgPasswordReset } from './messages';
import { getAppSettings } from './settings';

import { logger } from '@teams2/logger';
import { sendEmail } from './mailer';

const logLib = logger('domain:email');

interface EmailMessageProps {
  to: string;
  cc?: string;
  title: string;
  subject: string;
  text: string;
}

export function emailMessage({ to, subject, title, text, cc }: EmailMessageProps) {
  // chyba šablóny (napr. chýbajúce nastavenia) aj odoslania sa iba zaloguje (#285)
  msgFromTemplate(title, text)
    .then((html) => sendEmail({ to, subject, html, cc }))
    .then(() => {
      logLib.debug('emailMessage: email sent');
    })
    .catch((e) => {
      logLib.error('emailMessage: error sending email', e);
    });
}

/** pošle e-mail na systémovú adresu; chybu iba zaloguje – neošetrený reject by ukončil server (#285) */
function emailToAdmin(message: Omit<EmailMessageProps, 'to'>, source: string): void {
  getAppSettings()
    .then((s) => {
      if (s.sysEmail) {
        emailMessage({ ...message, to: s.sysEmail });
      } else {
        logLib.error('%s: no sysEmail in settings', source);
      }
    })
    .catch((e) => logLib.error('email: error %o', e));
}

/**
 * Záznam potrebný na zostavenie e-mailu. Ak neexistuje, vyhodí zrozumiteľnú chybu – e-maily sa
 * posielajú cez `fireAndForget`, takže sa iba zaloguje. #296
 */
async function required<T>(
  query: { exec(): Promise<T | null> },
  what: string,
  id: ObjectId | null | undefined,
): Promise<T> {
  const record = id ? await query.exec() : null;
  if (!record) {
    throw new Error(`E-mail sa nedá zostaviť: ${what} ${id?.toString() ?? '(bez ID)'} neexistuje.`);
  }
  return record;
}

const getTeam = (id: ObjectId) => required(teamRepository.findById(id).lean(), 'tím', id);
const getEvent = (id: ObjectId | null | undefined) =>
  required(eventRepository.findById(id).lean(), 'turnaj', id);
const getProgram = (id: ObjectId) => required(programRepository.findById(id).lean(), 'program', id);
const getUser = (id: ObjectId | null | undefined) =>
  required(userRepository.findById(id).lean(), 'používateľ', id);
const getRegistration = (id: ObjectId) =>
  required(registrationRepository.findById(id).lean(), 'registrácia', id);

export function emailPasswordReset(email: string, token: string) {
  // send email
  msgPasswordReset(email, token)
    .then((html) => sendEmail({ to: email, subject: 'Password reset', html }))
    .then(() => {
      logLib.debug('emailPasswordReset: email sent');
    })
    .catch((e) => {
      logLib.error('emailPasswordReset: error sending email', e);
    });
}

export function emailUserSignupToUser(to: string) {
  const subject = 'Účet bol vytvorený';
  const title = subject;
  const text = `Účet pre email ${to} bol vytvorený.`;
  emailMessage({ to, subject, title, text });
}

export function emailUserSignupToAdmin(to: string) {
  const subject = `Nový účet ${to}`;
  const title = subject;
  const text = `Účet pre email ${to} bol vytvorený.`;
  emailToAdmin({ subject, title, text }, 'emailUserSignupToAdmin');
}

export function emailEventChangedToCoach(options: EventChangeNotifyOptions & { teamName: string }) {
  const subject = `Turnaj upravený ${options.eventName}: ${options.changeTitle ?? ''}`;
  const title = subject;
  // zátvorky – predtým sa `? :` vyhodnotil nad celým reťazcom a v e-maile ostal iba text zmeny (#285)
  const text =
    `Turnaj ${options.eventName} programu ${options.programName}, na ktorý je váš tím ${options.teamName} registrovaný, bol upravený.` +
    (options.change ? '\n' + options.change : '') +
    `\nViac informácií o turnaji nájdete tu ${options.eventUrl}`;
  options.emails.forEach((to) => emailMessage({ to, subject, title, text }));
}

export interface EventChangeNotifyOptions {
  emails: string[];
  teamName?: string;
  eventName: string;
  programName: string;
  eventUrl: string;
  change?: string;
  changeTitle?: string;
}

export async function emailFoodItemChanged(options: {
  emails: string[];
  eventName: string;
  programName: string;
  oldItem: OrderData['items'][0];
  changes: Omit<OrderData['items'][0], '_id'>;
  regUrl: string;
}) {
  const subject = `Zmena v stravovaní na turnaji ${options.eventName}`;
  const title = subject;

  const text =
    `Usporiadateľ turnaja '${options.eventName}' programu '${options.programName}' zmenil položku stravovania.` +
    `\nAk ste stravovanie už objednali, prosím skontrolujte zmeny a prípadne kontaktujte usporiadateľa turnaja.` +
    `\n\nPôvodná položka: ${options.oldItem.name} - ${options.oldItem.unitPrice} EUR` +
    `\nNová položka: ${options.changes.name} - ${options.changes.unitPrice} EUR` +
    `\n\nViac informácií o zmenenách na registrácii nájdete tu ${options.regUrl}`;

  options.emails.forEach((to) => emailMessage({ to, subject, title, text }));
}

export function emailEventChangedToEventManagers(options: EventChangeNotifyOptions) {
  const subject = `Turnaj upravený ${options.eventName}: ${options.changeTitle ?? ''}`;
  const title = subject;
  const text =
    `Turnaj ${options.eventName} programu ${options.programName} bol upravený.` +
    (options.change ? '\n' + options.change : '') +
    `\nViac informácií o turnaji nájdete tu ${options.eventUrl}`;
  options.emails.forEach((to) => emailMessage({ to, subject, title, text }));
}

export async function emailEventManagerAdded(eventId: ObjectId, userId: ObjectId) {
  const ev = await getEvent(eventId);
  const user = await getUser(userId);

  const eventUrl = getServerConfig().clientAppRootUrl + appPath.event(eventId.toHexString());
  const subject = `Pridaný manažér pre turnaj ${ev.name}`;
  const title = subject;
  const text = `Používateľ ${user.username} (${user.firstName} ${user.lastName}) bol pridaný ako manažér turnaja ${ev.name}.\nViac informácií o turnaji nájdete tu ${eventUrl}`;

  // send to admin
  emailToAdmin({ subject, title, text }, 'emailEventManagerAdded');

  // send to event managers
  const eventManagers = await userRepository
    .find({ _id: { $in: ev.managersIds } })
    .lean()
    .exec();
  eventManagers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
}

export async function emailProgramManagerAdded(programId: ObjectId, userId: ObjectId) {
  const prg = await getProgram(programId);
  const user = await getUser(userId);

  const url = getServerConfig().clientAppRootUrl + appPath.program(programId.toHexString());
  const subject = `Pridaný manažér pre program ${prg.name}`;
  const title = subject;
  const text = `Používateľ ${user.username} (${user.firstName} ${user.lastName}) bol pridaný ako manažér programu ${prg.name}.\nViac informácií o programe nájdete tu ${url}`;

  // send to admin
  emailToAdmin({ subject, title, text }, 'emailProgramManagerAdded');

  // send to program managers
  const managers = await userRepository
    .find({ _id: { $in: prg.managersIds } })
    .lean()
    .exec();
  managers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
}

export function emailUserAcceptedGdprToAdmin(userEmail: string) {
  const subject = `Akceptované GDPR ${userEmail}`;
  const title = subject;
  const text = `Používateľ ${userEmail} akceptoval GDPR.`;
  emailToAdmin({ subject, title, text }, 'emailUserAcceptedGdprToAdmin');
}

export function emailUserRejectedGdprToAdmin(userEmail: string) {
  const subject = `Odmietnuté GDPR ${userEmail}`;
  const title = subject;
  const text = `Používateľ ${userEmail} odmietol GDPR.`;
  emailToAdmin({ subject, title, text }, 'emailUserRejectedGdprToAdmin');
}

export async function emailTeamSizeConfirmed(
  registrationId: ObjectId,
  eventId: ObjectId,
  teamId: ObjectId,
  confirmedBy: string,
) {
  const regUrl =
    getServerConfig().clientAppRootUrl + appPath.registration(registrationId.toString());
  const team = await getTeam(teamId);
  const event = await getEvent(eventId);

  const subject = `Veľkosť tímu potvrdená - ${team.name}`;
  const title = subject;
  const text = `Používateľ ${confirmedBy} potvrdil veľkosť tímu ${team.name} pre turnaj ${event.name}.\nDetaily registrácie nájdete tu ${regUrl}`;

  // email to admin
  emailToAdmin({ subject, title, text }, 'emailTeamSizeConfirmed');

  // email to event managers
  const eventManagers = await userRepository
    .find({ _id: { $in: event.managersIds } })
    .lean()
    .exec();
  eventManagers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
}

export async function emailFoodOrderUpdated(registration: RegistrationData, updatedBy: string) {
  const registrationUrl =
    getServerConfig().clientAppRootUrl + appPath.registration(registration._id.toString());
  const team = await getTeam(registration.teamId);

  if (!registration.foodOrder) {
    throw new Error(`Registrácia ${registration._id.toString()} nemá objednávku stravy.`);
  }
  const { items, note } = registration.foodOrder;

  const subject = `Objednávka stravy - ${team.name}`;
  const title = subject;
  const orderItems = items
    .map(
      (i, idx) =>
        `${idx + 1}) ${i.name} : ${i.unitPrice.toFixed(2)} EUR x ${i.quantity.toFixed(2)} ks = ${i.price.toFixed(2)} EUR`,
    )
    .join('\n');
  const text =
    `Používateľ ${updatedBy} objednal stravovanie pre tím ${team.name}.` +
    `\nDetaily registrácie nájdete tu ${registrationUrl}` +
    '\n\n' +
    orderItems +
    (note ? `\n\nPoznámka: ${note}` : '');

  // email to admin
  emailToAdmin({ subject, title, text }, 'emailFoodOrderUpdated');

  // email to event managers
  const event = await getEvent(registration.eventId);
  const eventManagers = await userRepository
    .find({ _id: { $in: event.managersIds } })
    .lean()
    .exec();
  eventManagers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
}

export async function emailFoodOrderRemoved(registration: RegistrationData, removedBy: string) {
  const registrationUrl =
    getServerConfig().clientAppRootUrl + appPath.registration(registration._id.toString());
  const team = await getTeam(registration.teamId);

  const subject = `Objednávka stravy zrušená - ${team.name}`;
  const title = subject;
  const text = `Používateľ ${removedBy} zrušil stravovanie pre tím ${team.name}.\nDetaily registrácie nájdete tu ${registrationUrl}`;

  // email to admin
  emailToAdmin({ subject, title, text }, 'emailFoodOrderRemoved');

  // email to event managers
  const event = await getEvent(registration.eventId);
  const eventManagers = await userRepository
    .find({ _id: { $in: event.managersIds } })
    .lean()
    .exec();
  eventManagers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
}

export async function emailEventRegistrationConfirmed(
  regId: ObjectId,
  eventId: ObjectId,
  teamId: ObjectId,
  confirmedBy: string,
) {
  const log = logLib.extend('emailRegistrationConfirmedEvent');
  const regUrl = getServerConfig().clientAppRootUrl + appPath.registration(regId.toString());
  const team = await getTeam(teamId);
  const event = await getEvent(eventId);

  const subject = `Registrácia tímu na turnaj potvrdená - ${team.name}`;
  const title = subject;
  const text = `Organizátor turnaja '${event.name}' potvrdil registráciu tímu ${team.name}.\nDetaily registrácie nájdete tu ${regUrl}`;

  // email to admin

  emailToAdmin(
    { subject, title, text: text + '\n\n Potvrdené:' + confirmedBy },
    'emailRegistrationConfirmed',
  );

  // email to event managers
  const eventManagers = await userRepository
    .find({ _id: { $in: event.managersIds } }, { username: 1 })
    .lean()
    .exec();
  eventManagers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
  log.debug(
    'email sent to event managers %s',
    eventManagers.map((m) => m.username),
  );

  // email to coaches
  const coaches = await userRepository
    .find({ _id: { $in: team.coachesIds } }, { username: 1 })
    .lean()
    .exec();
  coaches.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
}

export async function emailProgramRegistrationConfirmed(
  regId: ObjectId,
  programId: ObjectId,
  teamId: ObjectId,
  confirmedBy: string,
) {
  const log = logLib.extend('emailRegistrationConfirmedProg');
  const regUrl = getServerConfig().clientAppRootUrl + appPath.registration(regId.toString());
  const team = await getTeam(teamId);
  const program = await getProgram(programId);

  const subject = `Registrácia tímu do programu potvrdená - ${team.name}`;
  const title = subject;
  const text = `Organizátor programu '${program.name} potvrdil registráciu tímu ${team.name}.\nDetaily registrácie nájdete tu ${regUrl}`;

  // email to admin

  emailToAdmin(
    { subject, title, text: text + '\n\n Potvrdené:' + confirmedBy },
    'emailRegistrationConfirmed',
  );

  // email to program managers
  const programManagers = await userRepository
    .find({ _id: { $in: program.managersIds } }, { username: 1 })
    .lean()
    .exec();
  programManagers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
  log.debug(
    'email sent to event managers %s',
    programManagers.map((m) => m.username),
  );

  // email to coaches
  const coaches = await userRepository
    .find({ _id: { $in: team.coachesIds } }, { username: 1 })
    .lean()
    .exec();
  coaches.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
}

export async function emailTeamRegisteredForEvent(registrationId: ObjectId) {
  const log = logLib.extend('emailTeamRegisteredEvent');

  const reg = await getRegistration(registrationId);
  const [team, event, program] = await Promise.all([
    getTeam(reg.teamId),
    getEvent(reg.eventId),
    getProgram(reg.programId),
  ]);

  const regUrl =
    getServerConfig().clientAppRootUrl + appPath.registration(registrationId.toString());

  const coaches = await userRepository
    .find({ _id: { $in: team.coachesIds } }, { username: 1 })
    .lean()
    .exec();

  const em = await userRepository
    .find({ _id: { $in: event.managersIds } }, { username: 1 })
    .lean()
    .exec();

  const pm = await userRepository
    .find({ _id: { $in: program.managersIds } }, { username: 1 })
    .lean()
    .exec();

  const managers = em.concat(pm);

  const subject = `Registrácia tímu ${team.name} na turnaj ${event.name}`;
  const title = subject;
  const text = `Tím ${team.name} bol úspešne zaregistrovaný na turnaj ${event.name} programu ${program.name}.\nDetaily registrácie nájdete tu ${regUrl}`;

  coaches.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
  log.debug(
    'email sent to coaches %o',
    coaches.map((m) => m.username),
  );

  managers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
  log.debug(
    'email sent to managers %o',
    managers.map((m) => m.username),
  );
}

export async function emailTeamRegisteredForProgram(registrationId: ObjectId) {
  const log = logLib.extend('emailTeamRegisteredPrg');

  const reg = await getRegistration(registrationId);
  const [team, program] = await Promise.all([getTeam(reg.teamId), getProgram(reg.programId)]);

  const regUrl =
    getServerConfig().clientAppRootUrl + appPath.registration(registrationId.toString());

  const coaches = await userRepository
    .find({ _id: { $in: team.coachesIds } }, { username: 1 })
    .lean()
    .exec();

  const pm = await userRepository
    .find({ _id: { $in: program.managersIds } }, { username: 1 })
    .lean()
    .exec();

  const managers = pm;

  const subject = `Registrácia tímu ${team.name} do programu ${program.name}`;
  const title = subject;
  const text = `Tím ${team.name} bol úspešne zaregistrovaný do programu ${program.name}.\nDetaily registrácie nájdete ${regUrl}`;

  coaches.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
  log.debug(
    'email sent to coaches %o',
    coaches.map((m) => m.username),
  );

  managers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
  log.debug(
    'email sent to managers %o',
    managers.map((m) => m.username),
  );
}

export async function emailTeamUnregisteredFromEvent(registrationId: ObjectId) {
  const log = logLib.extend('emailTeamUnregisteredEvent');

  const reg = await getRegistration(registrationId);
  const [team, event, program] = await Promise.all([
    getTeam(reg.teamId),
    getEvent(reg.eventId),
    getProgram(reg.programId),
  ]);

  const regUrl = getServerConfig().clientAppRootUrl + appPath.registration(reg._id.toString());

  const canceledBy = await getUser(reg.canceledBy);

  const coaches = await userRepository
    .find({ _id: { $in: team.coachesIds } }, { username: 1 })
    .lean()
    .exec();

  const em = await userRepository
    .find({ _id: { $in: event.managersIds } }, { username: 1 })
    .lean()
    .exec();

  const pm = await userRepository
    .find({ _id: { $in: program.managersIds } }, { username: 1 })
    .lean()
    .exec();

  const managers = em.concat(pm);
  const coachEmails = coaches.map((c) => c.username);

  const subject = `Zrušenie registrácia tímu ${team.name}`;
  const title = subject;
  const text = `Registrácia tímu '${team.name}' na turnaji '${event.name}' programu ${program.name} bola zrušená užívateľom ${canceledBy.username} (${canceledBy.firstName} ${canceledBy.lastName}).\nDetaily registrácie nájdete tu ${regUrl}`;

  coachEmails.forEach((to) => emailMessage({ to, subject, title, text }));
  log.debug(
    'email sent to coaches %o',
    coaches.map((m) => m.username),
  );

  managers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
  log.debug(
    'email sent to managers %o',
    managers.map((m) => m.username),
  );
}

export async function emailTeamUnregisteredFromProgram(registrationId: ObjectId) {
  const log = logLib.extend('emailTeamUnregisteredPrg');

  const reg = await getRegistration(registrationId);
  const [team, program] = await Promise.all([getTeam(reg.teamId), getProgram(reg.programId)]);

  const regUrl =
    getServerConfig().clientAppRootUrl + appPath.registration(registrationId.toString());

  const coaches = await userRepository
    .find({ _id: { $in: team.coachesIds } }, { username: 1 })
    .lean()
    .exec();

  const pm = await userRepository
    .find({ _id: { $in: program.managersIds } }, { username: 1 })
    .lean()
    .exec();

  const managers = pm;
  const coachEmails = coaches.map((c) => c.username);

  const subject = `Zrušenie registrácia tímu ${team.name}`;
  const title = subject;
  const text = `Registrácia tímu ${team.name} v programe ${program.name} bola zrušená.\nDetaily registrácie nájdete tu ${regUrl}`;

  coachEmails.forEach((to) => emailMessage({ to, subject, title, text }));
  log.debug(
    'email sent to coaches %o',
    coaches.map((m) => m.username),
  );

  managers.forEach((m) => emailMessage({ to: m.username, subject, title, text }));
  log.debug(
    'email sent to managers %o',
    managers.map((m) => m.username),
  );
}

export async function emailUsernameChanged(
  oldUsername: string,
  newUsername: string,
  changedBy: string,
  userId: ObjectId,
) {
  const log = logLib.extend('emailUsernameChanged');
  const profileUrl = getServerConfig().clientAppRootUrl + appPath.profile(userId.toString());
  const subject = `Zmena emailu na profile ${oldUsername} na ${newUsername}`;
  const title = subject;
  const text =
    `Váš prihlasovaci email bol zmenený.\n` +
    `Pôvodný email bol ${oldUsername}.\n` +
    `Nový prihlasovací email je ${newUsername}.\n` +
    `Zmena bola vykonaná používateľom ${changedBy}.\n` +
    `V prípade, že je zmena nesprávna nás kontaktujte.\n` +
    `Váš profil je dostupný tu ${profileUrl}`;
  emailMessage({ to: oldUsername, subject, title, text });
  emailMessage({ to: newUsername, subject, title, text });
  emailToAdmin(
    {
      subject,
      title,
      text: `Email na profile ${oldUsername} bol zmenený na ${newUsername} používateľom ${changedBy}.\nProfil je dostupný tu ${profileUrl}`,
    },
    'emailUsernameChanged',
  );
  log.debug('email sent to %o and %o and to admin', oldUsername, newUsername);
}
