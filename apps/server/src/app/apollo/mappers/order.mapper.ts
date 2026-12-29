import { Order } from '../../_generated/graphql';
import { OrderData } from '../../models/order.model';
import { AddressMapper } from './address.mapper';
import { MapperOutput } from './mapper-output';

function toOrder(order: OrderData): Order;
function toOrder(order: OrderData | null | undefined): Order | null;
function toOrder(order: OrderData | null | undefined): Order | null {
  if (!order) {
    return null;
  }
  const u: MapperOutput<Order> = {
    id: order._id,
    createdOn: order.createdOn,
    updatedOn: order.updatedOn,
    invoicedOn: order.invoicedOn,
    invoiceRef: order.invoiceRef,
    sentOn: order.sentOn,
    note: order.note,
    items: order.items.map((item) => ({
      id: item._id,
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      price: item.price,
    })),
    billTo: AddressMapper.toAddress(order.billTo),
    shipTo: AddressMapper.toAddress(order.shipTo),
  };
  return u;
}

export const OrderMapper = { toOrder };
