/**
 * Kódy chýb a ich správy pre používateľa.
 *
 * Konvencia (#298): porušenie biznis pravidla, ktoré vie používateľ vyriešiť, server vracia
 * v `errors[]` payloadu mutácie s kódom odtiaľto. Chýbajúce oprávnenie a neočakávané chyby sú
 * GraphQL chyby (`extensions.code`, napr. `FORBIDDEN`).
 */
const errorMessages = {
  error: 'Vyskytla sa chyba',
  not_authorized: 'Nemáte oprávnenie na vykonanie tejto akcie.',
  wrong_input: 'Nesprávne vstupy.',

  // registrácie
  registration_failed: 'Registrácia sa nepodarila.',
  registration_not_found: 'Registrácia sa nenašla.',
  registration_failed_to_copy_items: 'Nepodarilo sa skopírovať fakturačné položky do registrácie.',
  registration_failed_to_send_email: 'Registrácia prebehla, ale nepodarilo sa odoslať e-mail.',
  team_already_registered: 'Tím je už zaregistrovaný.',
  team_not_found: 'Tím sa nenašiel.',
  team_addresses_missing: 'Tím nemá vyplnenú fakturačnú alebo dodaciu adresu.',
  cannot_cancel: 'Registráciu nie je možné zrušiť.',
  already_canceled: 'Registrácia už bola zrušená.',

  // pravidlá registrácie (#283)
  event_not_found: 'Turnaj sa nenašiel.',
  event_not_available: 'Turnaj je zrušený alebo archivovaný.',
  registration_closed: 'Termín registrácie na turnaj už uplynul.',
  event_past: 'Turnaj už prebehol.',
  not_invited: 'Na turnaj sa dá registrovať iba na pozvánku.',
  event_full: 'Turnaj je naplnený.',
  team_registered_for_other_event:
    'Tím je už v tomto programe zaregistrovaný na iný turnaj, ktorý sa ešte neodohral.',
  program_not_found: 'Program sa nenašiel.',
  program_not_active: 'Do programu sa momentálne nedá registrovať.',
  program_full: 'Program je naplnený.',
  registration_type_not_allowed: 'Tento typ registrácie program nepovoľuje.',

  // fakturácia a objednávky jedla
  registration_invoice_not_found: 'Faktúra za registráciu sa nenašla.',
  registration_invoice_post_error: 'Faktúru sa nepodarilo vystaviť.',
  registration_invoice_email_error: 'Faktúru sa nepodarilo odoslať e-mailom.',
  food_order_not_found: 'Objednávka jedla sa nenašla.',
  food_item_not_found: 'Položka objednávky jedla sa nenašla.',
  food_invoice_not_found: 'Faktúra za jedlo sa nenašla.',
  food_invoice_post_error: 'Faktúru za jedlo sa nepodarilo vystaviť.',
  food_invoice_email_error: 'Faktúru za jedlo sa nepodarilo odoslať e-mailom.',
} as const satisfies Record<string, string>;

/** kód chyby známy klientovi aj serveru */
export type ErrorCode = keyof typeof errorMessages;

/** kód GraphQL chyby (`extensions.code`) pri chýbajúcom oprávnení */
export const FORBIDDEN_ERROR_CODE = 'FORBIDDEN';

export function isErrorCode(code: string): code is ErrorCode {
  return Object.prototype.hasOwnProperty.call(errorMessages, code);
}

/** chybový kód (napr. z payloadu mutácie) → správa pre používateľa */
export function errorCodeToMessage(code: string, context?: string | null): string {
  const msg = isErrorCode(code) ? errorMessages[code] : undefined;
  // predtým `msg[1]` – vrátilo iba druhý znak správy (#290)
  return (msg ?? `Chyba ${code}.`) + (context ? ` (${context})` : '');
}
