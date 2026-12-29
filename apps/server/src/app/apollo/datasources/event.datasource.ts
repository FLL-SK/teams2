import { BaseDataSource } from './_base.datasource';
import { omitNulls } from '../../utils/omit-nulls';
import { fireAndForget } from '../../utils/fire-and-forget';
import {
  NewRecord,
  EventData,
  eventRepository,
  RegistrationData,
  registrationRepository,
  userRepository,
} from '../../models';
import {
  User,
  Event,
  CreateEventInput,
  CreateEventPayload,
  EventFilterInput,
  UpdateEventInput,
  UpdateEventPayload,
  PricelistItemInput,
  RegistrationPayload,
} from '../../_generated/graphql';
import { EventMapper, UserMapper } from '../mappers';
import { ObjectId } from 'mongodb';
import { QueryFilter } from 'mongoose';
import Dataloader from 'dataloader';
import { logger } from '@teams2/logger';
import { emailEventManagerAdded } from '../../utils/emails';
import { issueFoodInvoices, modifyFoodType } from '../../domains/event';

const logBase = logger('DS:Event');

export class EventDataSource extends BaseDataSource {
  declare private loader: Dataloader<string, Event | null, string>;

  protected override _initialize() {
    this.loader = new Dataloader(this.loaderFn.bind(this));
  }

  private async loaderFn(ids: readonly string[]): Promise<(Event | null)[]> {
    const oids = ids.map((id) => new ObjectId(id));
    const rec = await eventRepository.find({ _id: { $in: ids } }).exec();
    const data = oids.map((id) => rec.find((e) => e._id.equals(id)) ?? null);
    return data.map((r) => EventMapper.toEvent(r));
  }

  async getEvent(id: ObjectId | null | undefined): Promise<Event | null> {
    if (!id) return null;
    const event = this.loader.load(id.toString());
    return event;
  }

  async getEvents(filter?: EventFilterInput | null): Promise<Event[]> {
    const log = logBase.extend('getEvents');
    const q: QueryFilter<EventData> = {};
    if (filter?.programId) {
      q.programId = filter.programId;
    }
    if (filter?.isActive) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      q.date = { $not: { $lt: today } };
      q.deletedOn = null;
      q.archivedOn = null;
    }
    log.debug('filter=%o', q);

    const events = await eventRepository.find(q).sort({ programId: 1, date: 1 }).exec();
    log.debug('Found %o', events);
    return events.map((r) => EventMapper.toEvent(r));
  }

  async createEvent(input: CreateEventInput): Promise<CreateEventPayload> {
    await this.userGuard.require('Create event', this.userGuard.isAdmin(), () =>
      this.userGuard.isProgramManager(input.programId),
    );
    const { maxTeams, ...evtData } = input;
    const u: NewRecord<EventData> = {
      ...evtData,
      managersIds: [],
      foodTypes: [],
    };
    if (maxTeams && maxTeams > 0) {
      u.maxTeams = maxTeams;
    }
    const nu = await eventRepository.create(u);
    return { event: EventMapper.toEvent(nu) };
  }

  async updateEvent(eventId: ObjectId, input: UpdateEventInput): Promise<UpdateEventPayload> {
    await this.userGuard.require(
      'Update event',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );
    const u: Partial<EventData> = omitNulls(input, 'name');
    const nu = await eventRepository
      .findByIdAndUpdate(eventId, u, { returnDocument: 'after' })
      .exec();
    return { event: EventMapper.toEvent(nu) };
  }

  async deleteEvent(eventId: ObjectId): Promise<Event | null> {
    await this.userGuard.require(
      'Delete event',
      this.userGuard.isAdmin(),
      () => this.userGuard.isProgramManagerForEvent(eventId),
      () => this.userGuard.isEventManager(eventId),
    );
    const tq: Partial<RegistrationData> = { eventId: eventId, canceledOn: null };
    const teams = await registrationRepository.find(tq).lean().exec();
    if (teams.length > 0) {
      return null;
    }
    const u: Partial<EventData> = { deletedOn: new Date(), deletedBy: this.context.user._id };
    const ne = await eventRepository
      .findByIdAndUpdate(eventId, u, { returnDocument: 'after' })
      .exec();
    return EventMapper.toEvent(ne);
  }

  async undeleteEvent(eventId: ObjectId): Promise<Event | null> {
    await this.userGuard.require('Undelete event', this.userGuard.isAdmin(), () =>
      this.userGuard.isProgramManagerForEvent(eventId),
    );
    const u: Partial<EventData> = { deletedOn: null, deletedBy: this.context.user._id };
    const ne = await eventRepository
      .findByIdAndUpdate(eventId, u, { returnDocument: 'after' })
      .exec();
    return EventMapper.toEvent(ne);
  }

  async getEventsManagedBy(managerId: ObjectId): Promise<Event[]> {
    const events = await eventRepository.findEventsManagedByUser(managerId);
    return events.map((t) => EventMapper.toEvent(t));
  }

  async addEventManager(eventId: ObjectId, userId: ObjectId): Promise<Event | null> {
    await this.userGuard.require(
      'Add event manager',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );
    const event = await eventRepository
      .findOneAndUpdate(
        { _id: eventId },
        { $addToSet: { managersIds: userId } },
        { returnDocument: 'after' },
      )
      .exec();
    fireAndForget(emailEventManagerAdded(eventId, userId), 'emailEventManagerAdded');
    return EventMapper.toEvent(event);
  }

  async removeEventManager(eventId: ObjectId, userId: ObjectId): Promise<Event | null> {
    await this.userGuard.require(
      'Remove event manager',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );
    const event = await eventRepository
      .findOneAndUpdate(
        { _id: eventId },
        { $pull: { managersIds: userId } },
        { returnDocument: 'after' },
      )
      .exec();
    return EventMapper.toEvent(event);
  }

  async getEventManagers(eventId: ObjectId): Promise<User[]> {
    if (!(
      this.userGuard.isAdmin() ||
      (await this.userGuard.isEventManager(eventId)) ||
      (await this.userGuard.isProgramManagerForEvent(eventId))
    )) {
      return [];
    }

    const event = await eventRepository.findById(eventId).exec();
    if (!event) {
      throw new Error('Event not found');
    }
    const users = await Promise.all(
      event.managersIds.map(async (u) => userRepository.findById(u).exec()),
    );
    return users.filter((e) => !!e).map((r) => UserMapper.toUser(r));
  }

  async issueFoodInvoices(eventId: ObjectId): Promise<RegistrationPayload[]> {
    await this.userGuard.require(
      'Issue food invoices',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );
    return issueFoodInvoices(eventId);
  }

  async addFoodType(eventId: ObjectId): Promise<Event> {
    await this.userGuard.require(
      'Add food type',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );
    const foodType = { n: 'Nový typ stravy', up: 0 };
    const event = await eventRepository
      .findOneAndUpdate(
        { _id: eventId },
        { $push: { foodTypes: foodType } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!event) {
      throw new Error('Event not found');
    }
    return EventMapper.toEvent(event);
  }

  async removeFoodType(eventId: ObjectId, foodTypeId: ObjectId): Promise<Event> {
    await this.userGuard.require(
      'Remove food type',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );

    const ex = await registrationRepository
      .findOne({
        eventId,
        'foodOrder.items.productId': foodTypeId,
      })
      .exec();
    if (ex) {
      throw new Error('Food type is in use');
    }
    const event = await eventRepository
      .findOneAndUpdate(
        { _id: eventId },
        { $pull: { foodTypes: { _id: foodTypeId } } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!event) {
      throw new Error('Event not found');
    }
    return EventMapper.toEvent(event);
  }

  async updateFoodType(eventId: ObjectId, foodType: PricelistItemInput): Promise<Event> {
    await this.userGuard.require(
      'Update food type',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );

    if (!foodType.id) {
      throw new Error('Food type not found');
    }
    const event = await modifyFoodType(
      eventId,
      { ...foodType, _id: foodType.id },
      this.context.user._id,
    );

    if (!event) {
      throw new Error('Event not found');
    }
    return EventMapper.toEvent(event);
  }

  async updateFoodOrderDeadline(eventId: ObjectId, deadline: Date): Promise<Event> {
    await this.userGuard.require(
      'Update food order deadline',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );
    const event = await eventRepository
      .findOneAndUpdate(
        { _id: eventId },
        { $set: { foodOrderDeadline: deadline } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!event) {
      throw new Error('Event not found');
    }
    return EventMapper.toEvent(event);
  }

  async inviteTeam(eventId: ObjectId, teamId: ObjectId): Promise<Event> {
    await this.userGuard.require(
      'Invite team',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );
    const event = await eventRepository
      .findOneAndUpdate(
        { _id: eventId },
        { $addToSet: { invitedTeamsIds: teamId } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!event) {
      throw new Error('Event not found');
    }
    return EventMapper.toEvent(event);
  }

  async uninviteTeam(eventId: ObjectId, teamId: ObjectId): Promise<Event> {
    await this.userGuard.require(
      'Uninvite team',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );
    const event = await eventRepository
      .findOneAndUpdate(
        { _id: eventId },
        { $pull: { invitedTeamsIds: teamId } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!event) {
      throw new Error('Event not found');
    }
    return EventMapper.toEvent(event);
  }

  async archiveEvent(eventId: ObjectId): Promise<Event | null> {
    await this.userGuard.require(
      'Archive event',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );

    const ne = await eventRepository.archiveEvent(eventId, this.context.user._id);
    return EventMapper.toEvent(ne);
  }

  async unarchiveEvent(eventId: ObjectId): Promise<Event | null> {
    await this.userGuard.require(
      'Unarchive event',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );

    const ne = await eventRepository.unarchiveEvent(eventId, this.context.user._id);
    return EventMapper.toEvent(ne);
  }

  async toggleEventFoodOrderEnabled(
    eventId: ObjectId,
    enable?: boolean | null,
  ): Promise<Event | null> {
    await this.userGuard.require(
      'Toggle food order enabled',
      this.userGuard.isAdmin(),
      () => this.userGuard.isEventManager(eventId),
      () => this.userGuard.isProgramManagerForEvent(eventId),
    );

    const ne = await eventRepository.toggleFoodOrderEnabled(eventId, this.context.user._id, enable);
    return EventMapper.toEvent(ne);
  }
}
