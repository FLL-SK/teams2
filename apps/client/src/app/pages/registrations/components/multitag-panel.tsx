import React from 'react';
import { TagList } from '../../../components/tag-list';
import { TagFragmentFragment } from '../../../_generated/graphql';
import { Box, Button } from 'grommet';
import { useIsMobile } from '../../../utils/use-is-mobile';

interface MultitagPanelProps {
  onAdd: (tagIds: string[]) => unknown;
  onRemove: (tagIds: string[]) => unknown;
}

export function MultitagPanel(props: MultitagPanelProps) {
  const { onAdd, onRemove } = props;
  const isMobile = useIsMobile();

  const [selected, setSelected] = React.useState<TagFragmentFragment[]>([]);

  return (
    <Box direction="row" gap="small" wrap={isMobile} cssGap={isMobile}>
      <Box direction="row" pad="small" background="white">
        <TagList
          tags={selected}
          onRemove={(tagId) => setSelected(selected.filter((t) => t.id !== tagId))}
          onAdd={(tag) => {
            const tagIdx = selected.findIndex((t) => t.id === tag.id);
            if (tagIdx < 0) {
              setSelected([...selected, tag]);
            }
          }}
        />
      </Box>
      <Button
        plain={!isMobile}
        size="small"
        label={isMobile ? 'Pridaj vybraným' : 'Pridaj'}
        tip="Pridaj štítky vybraným tímom"
        onClick={() => onAdd(selected.map((t) => t.id))}
      />
      <Button
        plain={!isMobile}
        size="small"
        label={isMobile ? 'Odober vybraným' : 'Odober'}
        tip="Odober štítky vybraným tímom"
        onClick={() => onRemove(selected.map((t) => t.id))}
      />
    </Box>
  );
}
