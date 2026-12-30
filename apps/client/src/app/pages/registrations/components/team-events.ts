import { RegistrationListFragmentFragment } from '../../../_generated/graphql';

/** Názvy turnajov, na ktoré je tím registrovaný, podľa ID tímu. */
export type TeamEvents = Map<string, string[]>;

type RegistrationWithEvent = Pick<RegistrationListFragmentFragment, 'teamId' | 'eventId'> & {
  event?: { name: string } | null;
};

/** Zo všetkých (nezrušených) registrácií programu vyberie registrácie tímov na turnaje. */
export function getTeamEvents(registrations: RegistrationWithEvent[]): TeamEvents {
  const teamEvents: TeamEvents = new Map();
  for (const { teamId, eventId, event } of registrations) {
    if (eventId) {
      teamEvents.set(teamId, [...(teamEvents.get(teamId) ?? []), event?.name ?? 'neznámy turnaj']);
    }
  }
  return teamEvents;
}

export const formatTeamEvents = (events?: string[]) =>
  events?.length ? `Registrácia na turnaj: ${events.join(', ')}` : 'Bez registrácie na turnaj';
