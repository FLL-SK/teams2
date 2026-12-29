import { formatDate } from '@teams2/dateutils';
import { Box, Button, Text, Tip } from 'grommet';
import { Calendar, Close, Group } from 'grommet-icons';
import { BorderType, ColorType } from 'grommet/utils';

import { EventListFragmentFragment } from '../_generated/graphql';
import { getColor } from '../theme';
import { useIsMobile } from '../utils/use-is-mobile';
import { ButtonRow } from './button-row';
import { ListRow2 } from './list-row';

interface EventListTileProps {
  event: EventListFragmentFragment;
  selected?: boolean;
  onClick?: () => void;
  onRemove?: (e: EventListFragmentFragment) => void;
  hideProgram?: boolean;
  disabled?: boolean;
  showNotice?: { notice: string; color?: ColorType };
}

export function EventListTile(props: EventListTileProps) {
  const { event, selected, onClick, onRemove, hideProgram, disabled, showNotice } = props;
  const isMobile = useIsMobile();
  const border: BorderType = selected
    ? { color: getColor('brand'), size: 'large' }
    : { side: 'top' };

  const title = (
    <Box direction="row" align="center" gap="small">
      <Box
        height="30px"
        width={isMobile ? { width: '20px', min: '20px' } : '20px'}
        background={event.program.color ?? undefined}
      ></Box>
      <Box>
        <Text>{event.name}</Text>
        {!hideProgram && <Text size="small">{event.program.name}</Text>}
        {disabled && (
          <Text color="status-warning" size="small">
            Na tento turnaj sa nedá registrovať.
          </Text>
        )}
        {event.archivedOn && (
          <Text color="status-critical" size="small">
            Turnaj nie je aktívny.
          </Text>
        )}
      </Box>
    </Box>
  );

  const date = (
    <Box direction="row" gap="xsmall" align="center">
      <Calendar />
      <Text>{event.date ? formatDate(event.date) : 'neurčený'}</Text>
    </Box>
  );

  const teamsCount = `${event.registrationsCount}/${event.maxTeams ?? '-'}`;

  const notice = showNotice && (
    <Text color={showNotice.color} size="small">
      {showNotice.notice}
    </Text>
  );

  const removeButton = onRemove && (
    <Button
      plain
      hoverIndicator
      a11yTitle="Odstrániť"
      icon={<Close size="small" />}
      onClick={(e) => {
        e.stopPropagation();
        onRemove(event);
      }}
    />
  );

  if (isMobile) {
    return (
      <ListRow2
        columns="minmax(0, 1fr) auto"
        onClick={disabled ? undefined : onClick}
        pad="small"
        align="center"
        border={border}
      >
        <Box gap="xsmall">
          {title}
          <ButtonRow align="center" gap={{ column: 'medium', row: 'xsmall' }}>
            {date}
            <Text>Tímy: {teamsCount}</Text>
          </ButtonRow>
          {notice}
        </Box>
        {removeButton}
      </ListRow2>
    );
  }

  return (
    <ListRow2
      columns="1fr 180px 150px auto"
      onClick={disabled ? undefined : onClick}
      pad="small"
      align="center"
      border={border}
    >
      {title}
      {date}
      <Box gap="small">
        <Box direction="row" gap="small">
          <Tip content="Počet tímov / maximálny">
            <Box direction="row" gap="xsmall" align="center">
              <Group />
              <Text>{teamsCount}</Text>
            </Box>
          </Tip>
        </Box>
        {notice}
      </Box>
      {removeButton}
    </ListRow2>
  );
}
