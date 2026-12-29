import { Box, Button, Text, Tip } from 'grommet';
import { Group as GroupIcon, Cafeteria as CafeteriaIcon } from 'grommet-icons';
import { useMemo, useState } from 'react';
import { ListRow2 } from '../../../components/list-row';
import { Panel } from '../../../components/panel';
import { EventFragmentFragment, RegisteredTeamFragmentFragment } from '../../../_generated/graphql';
import { fullAddress } from '../../../utils/format-address';
import { formatTeamSize } from '../../../utils/format-teamsize';
import { handleExportRegisteredTeams } from './handle-export-teams';
import { useNavigate } from 'react-router';
import { appPath } from '@teams2/common';
import { Modal } from '../../../components/modal';
import { useAppUser } from '../../../components/app-user/use-app-user';
import { handleExportForEventHub } from './handle-export-for-eventhub';
import { ManageEventInvitesDialog } from './manage-event-invites-dialog';
import { ButtonRow } from '../../../components/button-row';
import { useIsMobile } from '../../../utils/use-is-mobile';

interface PanelEventTeamsProps {
  event: EventFragmentFragment;
  registrations?: RegisteredTeamFragmentFragment[];
  canEdit?: boolean;
  onInvite?: (teamId: string) => void;
  onUninvite?: (teamId: string) => void;
  invitableTeams?: { id: string; name: string; teamNo: string }[];
}

export function PanelEventTeams(props: PanelEventTeamsProps) {
  const { event, canEdit, registrations: regs } = props;
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [showCoachesEmails, setShowCoachesEmails] = useState(false);
  const [showManageInvites, setShowManageInvites] = useState(false);
  const { isAdmin, isEventManager, isProgramManager } = useAppUser();

  const coachesEmails: string[] = useMemo(
    () =>
      event && regs
        ? regs.reduce((t: string[], reg) => {
            const c = (reg?.coaches ?? []).map((c) => c.username).filter((c) => !t.includes(c));
            return [...t, ...c];
          }, [])
        : [],
    [event, regs],
  );

  if (!event) {
    return null;
  }

  return (
    <Panel title="Tímy" gap="small">
      {event.invitationOnly && (
        <Box gap="medium">
          <Text>
            Turnaj je len na pozvánky. Počet pozvaných tímov {event.invitedTeamsIds.length}
          </Text>

          {(isAdmin() || isEventManager(event.id) || isProgramManager(event.programId)) && (
            <Box direction="row">
              <Button label="Manažovať pozvánky" onClick={() => setShowManageInvites(true)} />
            </Box>
          )}
        </Box>
      )}
      <Box direction="row" wrap>
        {(regs ?? []).map((reg, idx) => (
          <ListRow2
            key={reg.id}
            columns={isMobile ? '30px minmax(0, 1fr)' : '50px 1fr 100px 100px auto'}
            pad="small"
            align="center"
            onClick={
              isAdmin() || isEventManager(event.id) || isProgramManager(event.programId)
                ? () => navigate(appPath.registration(reg.id))
                : undefined
            }
          >
            <Text>{idx + 1}</Text>
            <Box>
              <Text>{'(' + (reg.teamNo ? reg.teamNo : '') + ') ' + reg.name}</Text>
              <Text size="small">{fullAddress(reg.address)}</Text>
              {isMobile && canEdit && (
                <>
                  <Text size="small">
                    Počet členov: {formatTeamSize(reg)}
                    {!reg.sizeConfirmedOn && ' ?'}
                  </Text>
                  {reg.foodOrder && (
                    <Text size="small">
                      Objednané jedlo{reg.foodOrder.invoicedOn && ' (fakturované)'}
                    </Text>
                  )}
                </>
              )}
            </Box>

            {!isMobile && (
              <>
                <Box>
                  {canEdit && reg.foodOrder ? (
                    <Tip content="Objednávka jedla">
                      <CafeteriaIcon color={reg.foodOrder.invoicedOn ? 'green' : undefined} />
                    </Tip>
                  ) : null}
                </Box>

                <Box direction="row" gap="small">
                  {canEdit ? (
                    <>
                      <Tip content="Počet členov tímu">
                        <GroupIcon />
                      </Tip>
                      <Text>
                        {formatTeamSize(reg)}
                        {!reg.sizeConfirmedOn && ' ?'}
                      </Text>
                    </>
                  ) : null}
                </Box>
                <Box />
              </>
            )}
          </ListRow2>
        ))}
      </Box>

      {canEdit && (
        <ButtonRow>
          <Button
            label="Export tímov"
            onClick={() =>
              handleExportRegisteredTeams(event?.program.name ?? '', event.name, regs ?? [])
            }
          />
          <Button label="Emaily trénerov" onClick={() => setShowCoachesEmails(true)} />

          <Button
            label="Export pre EventHub"
            onClick={() =>
              handleExportForEventHub(event?.program.name ?? '', event.name, regs ?? [])
            }
          />
        </ButtonRow>
      )}

      <Modal
        title="Emaily trénerov"
        show={showCoachesEmails}
        onClose={() => setShowCoachesEmails(false)}
        height="medium"
        width="medium"
      >
        <Box overflow={{ vertical: 'auto' }}>
          {coachesEmails.map((email, idx) => (
            <Text key={idx}>{email}</Text>
          ))}
        </Box>
      </Modal>

      {showManageInvites && (
        <ManageEventInvitesDialog
          event={event}
          invitableTeams={props.invitableTeams ?? []}
          onClose={() => setShowManageInvites(false)}
          onInvite={props.onInvite}
          onUninvite={props.onUninvite}
        />
      )}
    </Panel>
  );
}
