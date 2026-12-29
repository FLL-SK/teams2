import { InvoiceItemData } from '../../models';
import { InvoiceItem } from '../../_generated/graphql';
import { MapperOutput } from './mapper-output';

function toInvoiceItem(item: InvoiceItemData): InvoiceItem;
function toInvoiceItem(item: InvoiceItemData | null | undefined): InvoiceItem | null;
function toInvoiceItem(item: InvoiceItemData | null | undefined): InvoiceItem | null {
  if (!item) {
    return null;
  }
  const u: MapperOutput<InvoiceItem> = {
    id: item._id,
    lineNo: item.lineNo,
    text: item.text,
    note: item.note,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    public: item.public,
  };
  return u;
}

export const InvoiceItemMapper = { toInvoiceItem };
