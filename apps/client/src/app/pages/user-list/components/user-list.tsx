import { ReactNode } from 'react';
import { Box, Text } from 'grommet';
import { ListCol } from '../../../components/list/list-col';
import { TextStriked } from '../../../components/text-striked';
import { UserListFragmentFragment } from '../../../_generated/graphql';
import { BaseList } from '../../../components/list/base-list';
import { appPath } from '@teams2/common';
import { formatFullName } from '../../../utils/format-fullname';
import { useIsMobile } from '../../../utils/use-is-mobile';

type UserListProps = {
  rowCount: number;
  rowGetter: (index: number) => UserListFragmentFragment | null;
  onEmptyList?: () => unknown;
  actionPanel: ReactNode;
  onSelect: (team: UserListFragmentFragment) => unknown;
};

interface UserListRowProps {
  data: UserListFragmentFragment;
}

function UserListRow(props: UserListRowProps) {
  const { data } = props;
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Box gap="xxsmall" pad={{ horizontal: 'small' }} width="100%">
        <ListCol linkPath={appPath.profile(data.id)}>
          <TextStriked striked={!!data.deletedOn} truncate>
            {data.username}
          </TextStriked>
        </ListCol>
        <Text size="small" truncate>
          {[formatFullName(data.firstName, data.lastName), data.phone].filter(Boolean).join(' · ')}
        </Text>
      </Box>
    );
  }

  return (
    <>
      <ListCol linkPath={appPath.profile(data.id)}>
        <TextStriked striked={!!data.deletedOn}>{data.username}</TextStriked>
      </ListCol>
      <ListCol>
        <Text>{formatFullName(data.firstName, data.lastName) ?? '-'}</Text>
      </ListCol>
      <ListCol>
        <Text>{data.phone ?? '-'}</Text>
      </ListCol>
    </>
  );
}

export function UserList(props: UserListProps) {
  const { rowCount, rowGetter, actionPanel, onSelect } = props;
  const isMobile = useIsMobile();

  return (
    <BaseList
      actionPanel={actionPanel}
      renderRow={(data) => <UserListRow data={data} />}
      cols={isMobile ? 'minmax(0, 1fr)' : '1fr 1fr 1fr'}
      rowCount={rowCount}
      rowGetter={rowGetter}
      rowHeight={isMobile ? 64 : 50}
      columnGap="medium"
      onRowSelect={(user) => onSelect && onSelect(user)}
    />
  );
}
