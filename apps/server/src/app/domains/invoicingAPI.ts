/* eslint-disable @typescript-eslint/no-unused-vars */
import { InvoiceItem } from '../_generated/graphql';
import { NewRecord, AddressData, InvoiceItemData } from '../models';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Invoice = any;

export type InvoicePostResult =
  | { status: 'ok'; id: string; createdOn: string; token?: string; total?: number }
  | { status: 'error'; error: string };

export interface InvoiceEmailOptions {
  id: string;
  to: string;
  cc?: string[];
  bcc?: string[];
  subject?: string;
}

export interface InvoiceIssuedBy {
  name?: string;
  email?: string | null;
  phone?: string;
  url?: string;
}

export type InvoiceEmailResult = { status: 'ok' } | { status: 'error'; error: string };

export class InvoicingAPI {
  getHeaders() {
    return {};
  }

  async postInvoice(invoice: Invoice): Promise<InvoicePostResult> {
    return { status: 'error', error: 'not implemented' };
  }

  constructInvoice(
    name: string,
    billTo: AddressData,
    shipTo: AddressData | undefined,
    items: NewRecord<InvoiceItemData>[],
    note: string,
    issuedBy: InvoiceIssuedBy,
  ) {
    return 'invoice';
  }

  async emailInvoice(options: InvoiceEmailOptions): Promise<InvoiceEmailResult> {
    return { status: 'error', error: 'not implemented' };
  }
}
