import { getEventFeeSource } from '@teams2/common';
import { EventData, InvoiceItemData, invoiceItemRepository } from '../models';

/** poplatky za registráciu na turnaj podľa nastavenia turnaja – vlastné, z programu alebo žiadne (#339) */
export async function findEventFees(
  event: Pick<EventData, '_id' | 'programId' | 'ownFeesAllowed' | 'inheritProgramFees'>,
): Promise<InvoiceItemData[]> {
  switch (getEventFeeSource(event)) {
    case 'event':
      return invoiceItemRepository.find({ eventId: event._id }).lean().exec();
    case 'program':
      return invoiceItemRepository.find({ programId: event.programId }).lean().exec();
    case 'none':
      return [];
  }
}
