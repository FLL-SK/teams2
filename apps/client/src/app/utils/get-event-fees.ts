import { getEventFeeSource } from '@teams2/common';
import { EventFragmentFragment, InvoiceItemFragmentFragment } from '../_generated/graphql';

/** poplatky za registráciu na turnaj – rovnaké pravidlo ako na serveri (#339) */
export function getEventFees(
  event: Pick<
    EventFragmentFragment,
    'ownFeesAllowed' | 'inheritProgramFees' | 'invoiceItems' | 'program'
  >,
): InvoiceItemFragmentFragment[] {
  switch (getEventFeeSource(event)) {
    case 'event':
      return event.invoiceItems;
    case 'program':
      return event.program.invoiceItems;
    case 'none':
      return [];
  }
}
