import { EventData } from '../../models';
import { Event, Product } from '../../_generated/graphql';
import { PricelistEntryMapper } from './pricelist.mapper';
import { MapperOutput, resolvedByField } from './mapper-output';

function toEvent(event: EventData): Event;
function toEvent(event: EventData | null | undefined): Event | null;
function toEvent(event: EventData | null | undefined): Event | null {
  if (!event) {
    return null;
  }

  const u: MapperOutput<Event> = {
    id: event._id,
    name: event.name,
    programId: event.programId,
    conditions: event.conditions,
    ownFeesAllowed: event.ownFeesAllowed,
    inheritProgramFees: event.inheritProgramFees,
    maxTeams: event.maxTeams,

    date: event.date,
    registrationEnd: event.registrationEnd,

    managersIds: event.managersIds,

    deletedOn: event.deletedOn,
    deletedBy: event.deletedBy,

    archivedOn: event.archivedOn,
    archivedBy: event.archivedBy,

    invoiceItems: [],
    managers: [],
    program: resolvedByField(),
    registrationsCount: 0,

    foodTypes: event.foodTypes.map((f) => PricelistEntryMapper.toPricelistEntry(f)),
    foodOrderDeadline: event.foodOrderDeadline,
    foodOrderEnabled: event.foodOrderEnabled,

    invitationOnly: event.invitationOnly,
    invitedTeamsIds: event.invitedTeamsIds ?? [],
    invitedTeams: [],
  };
  return u;
}

function toProduct(event: Event): Product;
function toProduct(event: Event | null | undefined): Product | null;
function toProduct(event: Event | null | undefined): Product | null {
  if (!event) {
    return null;
  }
  const u: MapperOutput<Product> = {
    id: event.id,
    type: 'EVENT',
    name: event.name,
    group: event.programId.toString(),
    note: null,
    price: 0,
  };
  return u;
}

export const EventMapper = { toEvent, toProduct };
