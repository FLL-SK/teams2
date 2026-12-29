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

/** obsah e-mailu; predmet je zároveň nadpisom v šablóne */
interface EmailContent {
  subject: string;
  text: string;
}

function emailTo(recipients: string[], { subject, text }: EmailContent): void {
  recipients.forEach((to) => emailMessage({ to, subject, title: subject, text }));
}

/** pošle e-mail na systémovú adresu; chybu iba zaloguje – neošetrený reject by ukončil server (#285) */
function emailToAdmin(content: EmailContent, source: string): void {
  getAppSettings()
    .then((s) => {
      if (s.sysEmail) {
        emailTo([s.sysEmail], content);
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

/** e-maily používateľov podľa ID */
async function getUsernames(ids: ObjectId[]): Promise<string[]> {
  const users = await userRepository
    .find({ _id: { $in: ids } }, { username: 1 })
    .lean()
    .exec();
  return users.map((u) => u.username);
}

const clientUrl = (path: string) => getServerConfig().clientAppRootUrl + path;
const registrationUrl = (id: ObjectId) => clientUrl(appPath.registration(id.toString()));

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
  emailTo([to], { subject: 'Účet bol vytvorený', text: `Účet pre email ${to} bol vytvorený.` });
}

export function emailUserSignupToAdmin(to: string) {
  emailToAdmin(
    { subject: `Nový účet ${to}`, text: `Účet pre email ${to} bol vytvorený.` },
    'emailUserSignupToAdmin',
  );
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

function eventChangedContent(options: EventChangeNotifyOptions, intro: string): EmailContent {
  return {
    subject: `Turnaj upravený ${options.eventName}: ${options.changeTitle ?? ''}`,
    // zátvorky – predtým sa `? :` vyhodnotil nad celým reťazcom a v e-maile ostal iba text zmeny (#285)
    text:
      intro +
      (options.change ? '\n' + options.change : '') +
      `\nViac informácií o turnaji nájdete tu ${options.eventUrl}`,
  };
}

export function emailEventChangedToCoach(options: EventChangeNotifyOptions & { teamName: string }) {
  const intro = `Turnaj ${options.eventName} programu ${options.programName}, na ktorý je váš tím ${options.teamName} registrovaný, bol upravený.`;
  emailTo(options.emails, eventChangedContent(options, intro));
}

export function emailEventChangedToEventManagers(options: EventChangeNotifyOptions) {
  const intro = `Turnaj ${options.eventName} programu ${options.programName} bol upravený.`;
  emailTo(options.emails, eventChangedContent(options, intro));
}

export async function emailFoodItemChanged(options: {
  emails: string[];
  eventName: string;
  programName: string;
  oldItem: OrderData['items'][0];
  changes: Omit<OrderData['items'][0], '_id'>;
  regUrl: string;
}) {
  emailTo(options.emails, {
    subject: `Zmena v stravovaní na turnaji ${options.eventName}`,
    text:
      `Usporiadateľ turnaja '${options.eventName}' programu '${options.programName}' zmenil položku stravovania.` +
      `\nAk ste stravovanie už objednali, prosím skontrolujte zmeny a prípadne kontaktujte usporiadateľa turnaja.` +
      `\n\nPôvodná položka: ${options.oldItem.name} - ${options.oldItem.unitPrice} EUR` +
      `\nNová položka: ${options.changes.name} - ${options.changes.unitPrice} EUR` +
      `\n\nViac informácií o zmenenách na registrácii nájdete tu ${options.regUrl}`,
  });
}

export async function emailEventManagerAdded(eventId: ObjectId, userId: ObjectId) {
  const ev = await getEvent(eventId);
  const user = await getUser(userId);
  const content = {
    subject: `Pridaný manažér pre turnaj ${ev.name}`,
    text: `Používateľ ${user.username} (${user.firstName} ${user.lastName}) bol pridaný ako manažér turnaja ${ev.name}.\nViac informácií o turnaji nájdete tu ${clientUrl(appPath.event(eventId.toHexString()))}`,
  };
  emailToAdmin(content, 'emailEventManagerAdded');
  emailTo(await getUsernames(ev.managersIds), content);
}

export async function emailProgramManagerAdded(programId: ObjectId, userId: ObjectId) {
  const prg = await getProgram(programId);
  const user = await getUser(userId);
  const content = {
    subject: `Pridaný manažér pre program ${prg.name}`,
    text: `Používateľ ${user.username} (${user.firstName} ${user.lastName}) bol pridaný ako manažér programu ${prg.name}.\nViac informácií o programe nájdete tu ${clientUrl(appPath.program(programId.toHexString()))}`,
  };
  emailToAdmin(content, 'emailProgramManagerAdded');
  emailTo(await getUsernames(prg.managersIds), content);
}

export function emailUserAcceptedGdprToAdmin(userEmail: string) {
  emailToAdmin(
    {
      subject: `Akceptované GDPR ${userEmail}`,
      text: `Používateľ ${userEmail} akceptoval GDPR.`,
    },
    'emailUserAcceptedGdprToAdmin',
  );
}

export function emailUserRejectedGdprToAdmin(userEmail: string) {
  emailToAdmin(
    { subject: `Odmietnuté GDPR ${userEmail}`, text: `Používateľ ${userEmail} odmietol GDPR.` },
    'emailUserRejectedGdprToAdmin',
  );
}

export async function emailTeamSizeConfirmed(
  registrationId: ObjectId,
  eventId: ObjectId,
  teamId: ObjectId,
  confirmedBy: string,
) {
  const team = await getTeam(teamId);
  const event = await getEvent(eventId);
  const content = {
    subject: `Veľkosť tímu potvrdená - ${team.name}`,
    text: `Používateľ ${confirmedBy} potvrdil veľkosť tímu ${team.name} pre turnaj ${event.name}.\nDetaily registrácie nájdete tu ${registrationUrl(registrationId)}`,
  };
  emailToAdmin(content, 'emailTeamSizeConfirmed');
  emailTo(await getUsernames(event.managersIds), content);
}

/** e-mail o objednávke stravy: admin a správcovia turnaja */
async function emailFoodOrder(
  registration: RegistrationData,
  content: EmailContent,
  source: string,
) {
  emailToAdmin(content, source);
  const event = await getEvent(registration.eventId);
  emailTo(await getUsernames(event.managersIds), content);
}

export async function emailFoodOrderUpdated(registration: RegistrationData, updatedBy: string) {
  const team = await getTeam(registration.teamId);
  if (!registration.foodOrder) {
    throw new Error(`Registrácia ${registration._id.toString()} nemá objednávku stravy.`);
  }
  const { items, note } = registration.foodOrder;
  const orderItems = items
    .map(
      (i, idx) =>
        `${idx + 1}) ${i.name} : ${i.unitPrice.toFixed(2)} EUR x ${i.quantity.toFixed(2)} ks = ${i.price.toFixed(2)} EUR`,
    )
    .join('\n');

  const content = {
    subject: `Objednávka stravy - ${team.name}`,
    text:
      `Používateľ ${updatedBy} objednal stravovanie pre tím ${team.name}.` +
      `\nDetaily registrácie nájdete tu ${registrationUrl(registration._id)}` +
      '\n\n' +
      orderItems +
      (note ? `\n\nPoznámka: ${note}` : ''),
  };
  await emailFoodOrder(registration, content, 'emailFoodOrderUpdated');
}

export async function emailFoodOrderRemoved(registration: RegistrationData, removedBy: string) {
  const team = await getTeam(registration.teamId);
  const content = {
    subject: `Objednávka stravy zrušená - ${team.name}`,
    text: `Používateľ ${removedBy} zrušil stravovanie pre tím ${team.name}.\nDetaily registrácie nájdete tu ${registrationUrl(registration._id)}`,
  };
  await emailFoodOrder(registration, content, 'emailFoodOrderRemoved');
}

/** e-mail o potvrdení registrácie: admin (aj s tým, kto potvrdil), správcovia a tréneri */
async function emailRegistrationConfirmed(
  content: EmailContent,
  confirmedBy: string,
  managersIds: ObjectId[],
  coachesIds: ObjectId[],
) {
  emailToAdmin(
    { ...content, text: content.text + '\n\n Potvrdené:' + confirmedBy },
    'emailRegistrationConfirmed',
  );
  emailTo(await getUsernames(managersIds), content);
  emailTo(await getUsernames(coachesIds), content);
}

export async function emailEventRegistrationConfirmed(
  regId: ObjectId,
  eventId: ObjectId,
  teamId: ObjectId,
  confirmedBy: string,
) {
  const team = await getTeam(teamId);
  const event = await getEvent(eventId);
  const content = {
    subject: `Registrácia tímu na turnaj potvrdená - ${team.name}`,
    text: `Organizátor turnaja '${event.name}' potvrdil registráciu tímu ${team.name}.\nDetaily registrácie nájdete tu ${registrationUrl(regId)}`,
  };
  await emailRegistrationConfirmed(content, confirmedBy, event.managersIds, team.coachesIds);
}

export async function emailProgramRegistrationConfirmed(
  regId: ObjectId,
  programId: ObjectId,
  teamId: ObjectId,
  confirmedBy: string,
) {
  const team = await getTeam(teamId);
  const program = await getProgram(programId);
  const content = {
    subject: `Registrácia tímu do programu potvrdená - ${team.name}`,
    text: `Organizátor programu '${program.name} potvrdil registráciu tímu ${team.name}.\nDetaily registrácie nájdete tu ${registrationUrl(regId)}`,
  };
  await emailRegistrationConfirmed(content, confirmedBy, program.managersIds, team.coachesIds);
}

/** načíta všetkých príjemcov a až potom posiela – trénerom a správcom */
async function emailToCoachesAndManagers(
  content: EmailContent,
  coachesIds: ObjectId[],
  ...managersIds: ObjectId[][]
) {
  const [coaches, ...managers] = await Promise.all([coachesIds, ...managersIds].map(getUsernames));
  emailTo(coaches, content);
  emailTo(managers.flat(), content);
}

async function getEventRegistration(registrationId: ObjectId) {
  const reg = await getRegistration(registrationId);
  const [team, event, program] = await Promise.all([
    getTeam(reg.teamId),
    getEvent(reg.eventId),
    getProgram(reg.programId),
  ]);
  return { reg, team, event, program };
}

async function getProgramRegistration(registrationId: ObjectId) {
  const reg = await getRegistration(registrationId);
  const [team, program] = await Promise.all([getTeam(reg.teamId), getProgram(reg.programId)]);
  return { team, program };
}

export async function emailTeamRegisteredForEvent(registrationId: ObjectId) {
  const { team, event, program } = await getEventRegistration(registrationId);
  const content = {
    subject: `Registrácia tímu ${team.name} na turnaj ${event.name}`,
    text: `Tím ${team.name} bol úspešne zaregistrovaný na turnaj ${event.name} programu ${program.name}.\nDetaily registrácie nájdete tu ${registrationUrl(registrationId)}`,
  };
  await emailToCoachesAndManagers(content, team.coachesIds, event.managersIds, program.managersIds);
}

export async function emailTeamRegisteredForProgram(registrationId: ObjectId) {
  const { team, program } = await getProgramRegistration(registrationId);
  const content = {
    subject: `Registrácia tímu ${team.name} do programu ${program.name}`,
    text: `Tím ${team.name} bol úspešne zaregistrovaný do programu ${program.name}.\nDetaily registrácie nájdete ${registrationUrl(registrationId)}`,
  };
  await emailToCoachesAndManagers(content, team.coachesIds, program.managersIds);
}

export async function emailTeamUnregisteredFromEvent(registrationId: ObjectId) {
  const { reg, team, event, program } = await getEventRegistration(registrationId);
  const canceledBy = await getUser(reg.canceledBy);
  const content = {
    subject: `Zrušenie registrácia tímu ${team.name}`,
    text: `Registrácia tímu '${team.name}' na turnaji '${event.name}' programu ${program.name} bola zrušená užívateľom ${canceledBy.username} (${canceledBy.firstName} ${canceledBy.lastName}).\nDetaily registrácie nájdete tu ${registrationUrl(registrationId)}`,
  };
  await emailToCoachesAndManagers(content, team.coachesIds, event.managersIds, program.managersIds);
}

export async function emailTeamUnregisteredFromProgram(registrationId: ObjectId) {
  const { team, program } = await getProgramRegistration(registrationId);
  const content = {
    subject: `Zrušenie registrácia tímu ${team.name}`,
    text: `Registrácia tímu ${team.name} v programe ${program.name} bola zrušená.\nDetaily registrácie nájdete tu ${registrationUrl(registrationId)}`,
  };
  await emailToCoachesAndManagers(content, team.coachesIds, program.managersIds);
}

export async function emailUsernameChanged(
  oldUsername: string,
  newUsername: string,
  changedBy: string,
  userId: ObjectId,
) {
  const profileUrl = clientUrl(appPath.profile(userId.toString()));
  const subject = `Zmena emailu na profile ${oldUsername} na ${newUsername}`;
  emailTo([oldUsername, newUsername], {
    subject,
    text:
      `Váš prihlasovaci email bol zmenený.\n` +
      `Pôvodný email bol ${oldUsername}.\n` +
      `Nový prihlasovací email je ${newUsername}.\n` +
      `Zmena bola vykonaná používateľom ${changedBy}.\n` +
      `V prípade, že je zmena nesprávna nás kontaktujte.\n` +
      `Váš profil je dostupný tu ${profileUrl}`,
  });
  emailToAdmin(
    {
      subject,
      text: `Email na profile ${oldUsername} bol zmenený na ${newUsername} používateľom ${changedBy}.\nProfil je dostupný tu ${profileUrl}`,
    },
    'emailUsernameChanged',
  );
}
