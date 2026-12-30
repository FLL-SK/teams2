import { Box, Text } from 'grommet';
import {
  Cafeteria as CafeteriaIcon,
  Checkmark,
  Deliver,
  Document,
  Group,
  Icon,
  Money,
} from 'grommet-icons';
import { appPath } from '@teams2/common';
import { RegistrationListFragmentFragment } from '../../../_generated/graphql';
import { CheckmarkDouble } from '../../../components/checkmark-double-icon';
import { ListCol } from '../../../components/list/list-col';
import { TagPill } from '../../../components/tag-pill';
import { TextStriked } from '../../../components/text-striked';
import { fullAddress } from '../../../utils/format-address';
import { formatTeamSize } from '../../../utils/format-teamsize';
import { formatTeamEvents, TeamEvents } from './team-events';

const colorOK = 'limegreen';
const colorNotOK = 'light-4';

function Status(props: { ok: boolean; label: string; title: string; SIcon: Icon }) {
  const { ok, label, title, SIcon } = props;
  return (
    <Box align="center" role="img" a11yTitle={title}>
      <SIcon color={ok ? colorOK : colorNotOK} />
      <Text size="xsmall" color={ok ? undefined : 'dark-5'}>
        {label}
      </Text>
    </Box>
  );
}

/** Výška karty – virtualizovaný zoznam ju potrebuje poznať vopred, preto má každý riadok textu pevné miesto. */
export const registrationCardHeight = (data: RegistrationListFragmentFragment | null) =>
  142 + (data?.event ? 22 : 0) + (data?.team.tags.length ? 32 : 0);

interface RegistrationCardProps {
  data: RegistrationListFragmentFragment;
  /** turnaje tímov; ak chýba, stav registrácie na turnaj sa nezobrazí */
  teamEvents?: TeamEvents;
}

/** Riadok zoznamu registrácií na telefóne. */
export function RegistrationCard({ data, teamEvents }: RegistrationCardProps) {
  const tooManyMembers =
    !!data.program.maxTeamSize && data.girlCount + data.boyCount > data.program.maxTeamSize;

  return (
    <Box gap="xxsmall" pad={{ horizontal: 'small' }} width="100%">
      <ListCol linkPath={appPath.registration(data.id)}>
        <TextStriked striked={!!data.team.deletedOn || !!data.canceledOn} truncate>
          {data.team.name}
        </TextStriked>
      </ListCol>
      <Text size="small" color="dark-5" truncate>
        {fullAddress(data.team.address)}
      </Text>
      {data.event && (
        <Text size="small" truncate>
          {data.event.name}
        </Text>
      )}
      <Text size="small" truncate>
        <Text size="small" color={tooManyMembers ? 'status-critical' : undefined}>
          Členovia: {formatTeamSize(data)}
        </Text>
        {` · Tímy/sety: ${data.impactedTeamCount ?? 0}/${data.setCount ?? 0}`}
        {data.shipmentGroup && ` · Zásielka č. ${data.shipmentGroup}`}
      </Text>
      <Box direction="row" justify="between">
        <Status
          ok={!!data.confirmedOn}
          label="Potvrdená"
          title={`Registrácia ${data.confirmedOn ? 'potvrdená' : 'nepotvrdená'}`}
          SIcon={Checkmark}
        />
        {teamEvents && (
          <Status
            ok={teamEvents.has(data.teamId)}
            label="Turnaj"
            title={formatTeamEvents(teamEvents.get(data.teamId))}
            SIcon={CheckmarkDouble}
          />
        )}
        <Status
          ok={!!data.invoiceIssuedOn}
          label="Faktúra"
          title={`Faktúra ${data.invoiceIssuedOn ? 'vystavená' : 'nevystavená'}`}
          SIcon={Document}
        />
        <Status
          ok={!!data.paidOn}
          label="Platba"
          title={`Faktúra ${data.paidOn ? 'zaplatená' : 'nezaplatená'}`}
          SIcon={Money}
        />
        <Status
          ok={!!data.shippedOn}
          label="Zásielka"
          title={`Zásielka ${data.shippedOn ? 'odoslaná' : 'neodoslaná'}`}
          SIcon={Deliver}
        />
        <Status
          ok={!!data.sizeConfirmedOn}
          label="Počet"
          title={`Veľkosť tímu ${data.sizeConfirmedOn ? 'potvrdená' : 'nepotvrdená'}`}
          SIcon={Group}
        />
        <Status
          ok={!!data.foodOrder}
          label="Jedlo"
          title={`Stravovanie ${data.foodOrder ? 'objednané' : 'neobjednané'}`}
          SIcon={CafeteriaIcon}
        />
      </Box>
      {data.team.tags.length > 0 && (
        <Box direction="row" overflow="hidden">
          {data.team.tags.map((tag) => (
            <TagPill key={tag.id} tag={tag} size="small" />
          ))}
        </Box>
      )}
    </Box>
  );
}
