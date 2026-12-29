import { Tag } from '../../_generated/graphql';
import { TagData } from '../../models';
import { MapperOutput } from './mapper-output';

function toTag(tag: TagData): Tag;
function toTag(tag: TagData | null | undefined): Tag | null;
function toTag(tag: TagData | null | undefined): Tag | null {
  if (!tag) {
    return null;
  }
  const u: MapperOutput<Tag> = {
    id: tag._id,
    label: tag.label,
    color: tag.color,
    deletedOn: tag.deletedOn,
    deletedBy: tag.deletedBy,
  };
  return u;
}

export const TagMapper = { toTag };
