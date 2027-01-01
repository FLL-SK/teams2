import { appPath, EventFeeSource, getEventFeeSource } from '@teams2/common';
import { formatDate } from '@teams2/dateutils';
import { Anchor, Box, Button, Text } from 'grommet';
import { useState, useCallback } from 'react';
import { useAppUser } from '../../../components/app-user/use-app-user';
import { EditEventDialog } from '../../../components/dialogs/edit-event-dialog';
import { LabelValue } from '../../../components/label-value';
import { LabelValueGroup } from '../../../components/label-value-group';
import { Modal } from '../../../components/modal';
import { useNotification } from '../../../components/notifications/notification-provider';
import { Panel } from '../../../components/panel';
import {
  EventFragmentFragment,
  ArchiveEventDocument,
  ArchiveEventMutation,
  ArchiveEventMutationVariables,
  DeleteEventDocument,
  DeleteEventMutation,
  DeleteEventMutationVariables,
  UpdateEventDocument,
  UpdateEventMutation,
  UpdateEventMutationVariables,
} from '../../../_generated/graphql';
import { useMutation } from '@apollo/client/react';
import { YesNoDialog } from '../../../components/dialogs/yes-no-dialog';
import { MD } from '../../../components/md';
import { ButtonRow } from '../../../components/button-row';

const feeSourceLabels: Record<EventFeeSource, string> = {
  event: 'vlastné',
  program: 'z programu',
  none: 'žiadne',
};

interface PanelEventDetailsProps {
  event: EventFragmentFragment;
  canEdit?: boolean;
}

export function PanelEventDetails(props: PanelEventDetailsProps) {
  const { event, canEdit } = props;
  const { notify } = useNotification();
  const { isAdmin, isEventManager } = useAppUser();
  const [showEventTerms, setShowEventTerms] = useState<boolean>(false);
  const [showEventEditDialog, setShowEventEditDialog] = useState(false);
  const [confirmEventDelete, setConfirmEventDelete] = useState(false);
  const [confirmEventArchive, setConfirmEventArchive] = useState(false);

  const [updateEvent] = useMutation<UpdateEventMutation, UpdateEventMutationVariables>(
    UpdateEventDocument,
    {
      onError: (e) => notify.error('Nepodarilo sa aktualizovať turnaj', e.message),
    },
  );

  const [deleteEvent] = useMutation<DeleteEventMutation, DeleteEventMutationVariables>(
    DeleteEventDocument,
    {
      onError: (e) => notify.error('Nepodarilo sa odstrániť turnaj.', e.message),
    },
  );

  const [archiveEvent] = useMutation<ArchiveEventMutation, ArchiveEventMutationVariables>(
    ArchiveEventDocument,
    {
      onError: (e) => notify.error('Nepodarilo sa archivovať turnaj.', e.message),
    },
  );

  const handleDeleteEvent = useCallback(() => {
    if (event?.registrationsCount === 0) {
      void deleteEvent({
        variables: { id: event?.id },
        onCompleted: () => notify.info('Turnaj bol zrušený.'),
      });
    } else {
      notify.error('Nie je možné vymazať turnaj, na ktorý je prihlásený jeden alebo viac tímov.');
    }
  }, [deleteEvent, event, notify]);

  if (!event) {
    return null;
  }

  return (
    <Panel title="Detaily turnaja">
      <Box gap="medium">
        <LabelValueGroup labelWidth="250px" gap="small" direction="row">
          <LabelValue label="Program">
            <Text>
              <Anchor label={event?.program.name} href={appPath.program(event?.programId)} />
            </Text>
          </LabelValue>
          <LabelValue label="Názov" value={event?.name} />
          <LabelValue
            label="Dátum turnaja"
            value={event?.date ? formatDate(event?.date) : 'neurčený'}
          />
          <LabelValue label="Typ">
            <Text>{event?.invitationOnly ? 'Iba pre pozvané tímy' : 'Otvorený'}</Text>
          </LabelValue>
          {(isAdmin() || isEventManager(event.id)) && (
            <LabelValue label="Poplatky turnaja">
              {feeSourceLabels[getEventFeeSource(event)]}
            </LabelValue>
          )}
          <LabelValue label="Podmienky">
            <Box background="light-2" flex pad="small">
              {(event?.conditions ?? '').length > 0 ? (
                <>
                  <Box flex height={{ max: '200px' }} overflow={'auto'}>
                    <MD>{event?.conditions ?? ''}</MD>
                  </Box>
                  <Anchor label="Zobraz" onClick={() => setShowEventTerms(true)} />
                </>
              ) : (
                <Text color="dark-5">
                  Turnaj nemá určené špeciálne podmienky pre účasť tímov. Platia podmienky programu.
                </Text>
              )}
            </Box>
          </LabelValue>
          <LabelValue
            label="Koniec registrácie"
            value={event?.registrationEnd ? formatDate(event?.registrationEnd) : 'neurčený'}
          />
          <LabelValue
            label="Maximálny počet tímov"
            value={(event?.maxTeams ?? 'neurčený').toString()}
          />
        </LabelValueGroup>

        {canEdit && (
          <ButtonRow>
            <Button
              label="Zmeniť"
              onClick={() => setShowEventEditDialog(true)}
              disabled={!canEdit}
            />
            <Button
              label="Odstrániť"
              color="status-critical"
              onClick={() => setConfirmEventDelete(true)}
              disabled={!canEdit || !!event.deletedOn}
            />
            <Button
              label="Archivovať"
              color="status-warning"
              onClick={() => setConfirmEventArchive(true)}
              disabled={!canEdit || !!event.deletedOn || !!event.archivedOn}
            />
          </ButtonRow>
        )}
      </Box>
      <EditEventDialog
        show={showEventEditDialog}
        event={event}
        onClose={() => setShowEventEditDialog(false)}
        onSubmit={(values) => updateEvent({ variables: { id: event.id, input: { ...values } } })}
      />
      <Modal
        show={showEventTerms}
        title="Podmienky turnaja"
        onClose={() => setShowEventTerms(false)}
        width="100vw"
        height="100vh"
        showButton
      >
        <Box flex pad="medium" height={{ max: '100%' }} overflow="auto">
          <MD>{event?.conditions ?? ''}</MD>
        </Box>
      </Modal>
      {confirmEventDelete && (
        <YesNoDialog
          title="Zrušiť turnaj"
          message="Naozaj chcete zrušiť tento turnaj?"
          onYes={async () => handleDeleteEvent()}
          onClose={() => setConfirmEventDelete(false)}
        />
      )}
      {confirmEventArchive && (
        <YesNoDialog
          title="Archivovať turnaj"
          message="Naozaj chcete archivovať tento turnaj?"
          onYes={async () => {
            void archiveEvent({
              variables: { eventId: event.id },
              onCompleted: () => notify.info('Turnaj bol archivovaný.'),
            });
          }}
          onClose={() => setConfirmEventArchive(false)}
        />
      )}
    </Panel>
  );
}
