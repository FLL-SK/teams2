import { ObjectId } from 'mongodb';
import type { EventData, OrderData } from '../../models';
import { EventMapper } from './event.mapper';
import { OrderMapper } from './order.mapper';

describe('mappery (#296)', () => {
  const address = { _id: new ObjectId(), name: 'Škola', street: 'Ul. 1', city: 'BA', zip: '81101' };

  it('chýbajúci záznam vráti null', () => {
    expect(EventMapper.toEvent(null)).toBeNull();
    expect(OrderMapper.toOrder(undefined)).toBeNull();
  });

  it('turnaj bez zoznamu pozvaných tímov má prázdny zoznam (pole je v schéme povinné)', () => {
    const event: EventData = {
      _id: new ObjectId(),
      name: 'Turnaj BA',
      programId: new ObjectId(),
      managersIds: [],
      foodTypes: [{ _id: new ObjectId(), n: 'Obed', up: 4 }],
    };
    const e = EventMapper.toEvent(event);
    expect(e.invitedTeamsIds).toEqual([]);
    expect(e.foodTypes).toEqual([{ id: event.foodTypes[0]._id, n: 'Obed', u: undefined, up: 4 }]);
  });

  it('adresy objednávky majú id', () => {
    const order: OrderData = {
      _id: new ObjectId(),
      createdOn: new Date(),
      billTo: address,
      items: [],
    };
    const o = OrderMapper.toOrder(order);
    expect(o.billTo).toMatchObject({ id: address._id, name: 'Škola' });
    expect(o.shipTo).toBeNull();
  });
});
