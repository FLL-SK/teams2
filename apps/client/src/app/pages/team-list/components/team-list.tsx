import { ReactNode } from 'react';
import { Box, Text } from 'grommet';
import { ListCol } from '../../../components/list/list-col';
import { TextStriked } from '../../../components/text-striked';
import { TeamListFragmentFragment } from '../../../_generated/graphql';
import { BaseList } from '../../../components/list/base-list';
import { appPath } from '@teams2/common';
import { fullAddress } from '../../../utils/format-address';
import styled from 'styled-components';
type Index = { index: number };
import { TagPill } from '../../../components/tag-pill';
import { useIsMobile } from '../../../utils/use-is-mobile';

type TeamListProps = {
  rowCount: number;
  rowGetter: (index: number) => TeamListFragmentFragment | null;
  onEmptyList?: () => unknown;
  actionPanel: ReactNode;
  onSelect: (team: TeamListFragmentFragment) => unknown;
};

interface TeamListRowProps {
  data: TeamListFragmentFragment;
}

function TeamListRow(props: TeamListRowProps) {
  const { data } = props;
  const isMobile = useIsMobile();

  const tags = (
    <Box direction="row">
      {data.tags
        .filter((t) => !t.deletedOn)
        .map((tag) => (
          <TagPill key={tag.id} tag={tag} size="small" />
        ))}
    </Box>
  );

  if (isMobile) {
    return (
      <Box gap="xxsmall" pad={{ horizontal: 'small' }} width="100%">
        <ListCol linkPath={appPath.team(data.id)}>
          <TextStriked striked={!!data.deletedOn} truncate>
            {data.name}
          </TextStriked>
        </ListCol>
        <Text size="small" color="dark-5" truncate>
          {fullAddress(data.address)}
        </Text>
        <Box overflow="hidden">{tags}</Box>
      </Box>
    );
  }

  return (
    <>
      <ListCol linkPath={appPath.team(data.id)}>
        <TextStriked striked={!!data.deletedOn} truncate="tip">
          {data.name}
        </TextStriked>
        {tags}
      </ListCol>

      <ListCol>
        <Text>{fullAddress(data.address)}</Text>
      </ListCol>
    </>
  );
}

const ListWrapper = styled(Box)`
  overflow-x: clip;
  overflow-y: hidden;
  min-height: 100%;
`;

export function TeamList(props: TeamListProps) {
  const { rowCount, rowGetter, actionPanel, onSelect } = props;

  const isMobile = useIsMobile();

  const getHeight = ({ index }: Index) => {
    const hasTags = (rowGetter(index)?.tags.length ?? 0) > 0;
    if (isMobile) {
      return hasTags ? 96 : 64;
    }
    return hasTags ? 100 : 50;
  };

  return (
    <ListWrapper>
      <BaseList
        actionPanel={actionPanel}
        renderRow={(data) => <TeamListRow data={data} />}
        cols={isMobile ? 'minmax(0, 1fr)' : '1fr 2fr'}
        rowCount={rowCount}
        rowGetter={rowGetter}
        rowHeight={getHeight}
        columnGap="medium"
        onRowSelect={(team) => onSelect && onSelect(team)}
      />
    </ListWrapper>
  );
}
