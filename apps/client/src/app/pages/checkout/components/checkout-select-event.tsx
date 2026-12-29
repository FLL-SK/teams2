import React from 'react';
import { Box, Button, Spinner, Text } from 'grommet';
import { EventListTile } from '../../../components/event-list-tile';
import {
  EventListFragmentFragment,
  GetEventsDocument,
  GetEventsQuery,
  GetEventsQueryVariables,
  TeamRegistrationFragmentFragment,
} from '../../../_generated/graphql';
import { useLazyQuery } from '@apollo/client/react';
import { CheckoutDetails } from './types';
import { ColorType } from 'grommet/utils';
import { useAppUser } from '../../../components/app-user/use-app-user';
import { hasUpcomingEventRegistration } from './has-upcoming-event-registration';
import { ButtonRow } from '../../../components/button-row';

interface CheckoutSelectEventProps {
  details: CheckoutDetails;
  ignoreEvents?: string[];
  /** registrácie tímu – v programe je povolený iba jeden neodohraný turnaj (#241) */
  teamRegistrations?: TeamRegistrationFragmentFragment[];
  onSubmit: (event: EventListFragmentFragment) => void;
  nextStep: () => void;
  prevStep: () => void;
  cancel: () => void;
}

export function CheckoutSelectEvent(props: CheckoutSelectEventProps) {
  const {
    details,
    onSubmit,
    nextStep,
    prevStep,
    cancel,
    ignoreEvents = [],
    teamRegistrations = [],
  } = props;
  const { isAdmin } = useAppUser();
  const [fetchEvents, { data, loading }] = useLazyQuery<GetEventsQuery, GetEventsQueryVariables>(
    GetEventsDocument,
    {
      fetchPolicy: 'network-only',
    },
  );
  const [today] = React.useState(new Date(new Date().setHours(0, 0, 0, 0)).toISOString());

  React.useEffect(() => {
    if (details.program) {
      void fetchEvents({
        variables: { filter: { programId: details.program.id, isActive: true } },
      });
    }
  }, [details.program, fetchEvents]);

  // admin má výnimku, rovnako ako na serveri
  const hasOtherEvent =
    !isAdmin() && hasUpcomingEventRegistration(teamRegistrations, details.program?.id, today);

  const df = React.useCallback(
    (event: EventListFragmentFragment) => {
      if (
        event.invitationOnly &&
        event.invitedTeamsIds.findIndex((id) => id === details.teamId) === -1
      ) {
        return {
          isDisabled: true,
          notice: 'Len na pozvánky',
          color: 'status-warning' as ColorType,
        };
      }

      if (event.registrationEnd && event.registrationEnd < today) {
        return {
          isDisabled: true,
          notice: 'Registrácia skončila',
          color: 'status-warning' as ColorType,
        };
      }

      if (event.maxTeams && event.registrationsCount >= event.maxTeams) {
        return {
          isDisabled: true,
          notice: 'Turnaj je naplnený',
          color: 'status-critical' as ColorType,
        };
      }

      if (event.date && event.date < today) {
        return {
          isDisabled: true,
          notice: 'Turnaj už prebehol',
          color: 'status-warning' as ColorType,
        };
      }

      if (ignoreEvents.find((e) => e === event.id)) {
        return { isDisabled: true, notice: '', color: 'status-ok' as ColorType };
      }

      if (hasOtherEvent) {
        return {
          isDisabled: true,
          notice: 'Tím je už registrovaný na iný turnaj',
          color: 'status-warning' as ColorType,
        };
      }

      return { isDisabled: false, notice: '', color: 'status-ok' as ColorType };
    },
    [ignoreEvents, today, details.teamId, hasOtherEvent],
  );

  if (loading) {
    return <Spinner />;
  }

  const events = data?.getEvents ?? [];

  return (
    <Box gap="medium">
      <Text>Vyberte turnaj na ktorý sa chcete registrovať:</Text>

      {events.map((event) => (
        <EventListTile
          key={event.id}
          event={event}
          onClick={() => onSubmit(event)}
          selected={details.event?.id === event.id}
          disabled={df(event).isDisabled}
          showNotice={df(event)}
        />
      ))}

      <ButtonRow justify="between">
        <Button label="Späť" onClick={prevStep} />
        <Button plain label="Zrušiť" hoverIndicator onClick={cancel} />
        <Button primary label="Pokračovať" onClick={nextStep} disabled={!details.event?.id} />
      </ButtonRow>
    </Box>
  );
}
