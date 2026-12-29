import { ObjectId } from 'mongodb';
import { Schema } from 'mongoose';
import { AddressData, addressSchema } from './address.model';

export interface OrderItemData {
  _id: ObjectId;
  productId: ObjectId;
  name: string;
  quantity: number;
  unitPrice: number;
  /** total price for quantity of this item */
  price: number;
}

export interface OrderData {
  _id: ObjectId;
  createdOn: Date;
  updatedOn?: Date | null;
  invoicedOn?: Date | null;
  invoiceRef?: string | null;
  sentOn?: Date | null;
  note?: string | null;
  billTo: AddressData;
  shipTo?: AddressData | null;
  items: OrderItemData[];
}

const Types = Schema.Types;

export const orderSchema = new Schema<OrderData>(
  {
    createdOn: { type: Types.Date, required: true },
    updatedOn: { type: Types.Date },
    invoicedOn: { type: Types.Date },
    invoiceRef: { type: Types.String },
    sentOn: { type: Types.Date },
    billTo: { type: addressSchema, required: true },
    shipTo: { type: addressSchema, required: false },
    note: { type: Types.String },
    items: [
      {
        productId: { type: Types.ObjectId, required: true },
        name: { type: Types.String, required: true },
        quantity: { type: Types.Number, required: true },
        unitPrice: { type: Types.Number, required: true },
        price: { type: Types.Number, required: true },
      },
    ],
  },
  { collation: { locale: 'sk', strength: 1 }, _id: true },
);
