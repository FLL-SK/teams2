import { PricelistItem } from '../../_generated/graphql';
import { PricelistEntryData } from '../../models';
import { MapperOutput } from './mapper-output';

function toPricelistEntry(entry: PricelistEntryData): PricelistItem;
function toPricelistEntry(entry: PricelistEntryData | null | undefined): PricelistItem | null;
function toPricelistEntry(entry: PricelistEntryData | null | undefined): PricelistItem | null {
  if (!entry) {
    return null;
  }
  const u: MapperOutput<PricelistItem> = {
    id: entry._id,
    n: entry.n,
    u: entry.u,
    up: entry.up,
  };
  return u;
}

export const PricelistEntryMapper = { toPricelistEntry };
