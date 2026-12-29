import { TeamRegistrationFragmentFragment } from '../../../_generated/graphql';

type TeamRegistration = Pick<TeamRegistrationFragmentFragment, 'programId' | 'canceledOn'> & {
  event?: Pick<
    NonNullable<TeamRegistrationFragmentFragment['event']>,
    'date' | 'deletedOn' | 'archivedOn'
  > | null;
};

/**
 * Má tím v programe nezrušenú registráciu na turnaj, ktorý sa ešte neodohral? (#241)
 * Rovnaké pravidlo ako na serveri (`checkOtherEventRegistrations`).
 * @param today začiatok dnešného dňa ako UTC ISO reťazec
 */
export function hasUpcomingEventRegistration(
  registrations: TeamRegistration[],
  programId: string | undefined,
  today: string,
): boolean {
  return registrations.some(
    ({ canceledOn, event, programId: regProgramId }) =>
      !canceledOn &&
      regProgramId === programId &&
      !!event &&
      !event.deletedOn &&
      !event.archivedOn &&
      !(event.date && event.date < today),
  );
}
