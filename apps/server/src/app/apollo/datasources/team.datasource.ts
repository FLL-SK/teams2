import { BaseDataSource } from './_base.datasource';
import { omitNulls } from '../../utils/omit-nulls';
import {
  NewRecord,
  registrationRepository,
  TeamData,
  teamRepository,
  userRepository,
} from '../../models';
import {
  CreateTeamInput,
  TeamPayload,
  Team,
  UpdateTeamInput,
  User,
  Registration,
  Tag,
  TeamFilterInput,
} from '../../_generated/graphql';
import { RegistrationMapper, TeamMapper } from '../mappers';
import { ObjectId } from 'mongodb';
import Dataloader from 'dataloader';
import { QueryFilter } from 'mongoose';
import { logger } from '@teams2/logger';

const logBase = logger('DS:Team');

export class TeamDataSource extends BaseDataSource {
  declare private loader: Dataloader<string, Team | null, string>;

  protected override _initialize() {
    this.loader = new Dataloader(this.loaderFn.bind(this));
  }

  private async loaderFn(ids: readonly string[]): Promise<(Team | null)[]> {
    const oids = ids.map((id) => new ObjectId(id));
    const rec = await teamRepository.find({ _id: { $in: oids } }).exec();
    const data = oids.map((id) => rec.find((e) => e._id.equals(id)) ?? null);
    return data.map((r) => TeamMapper.toTeam(r));
  }

  async getTeam(id: ObjectId): Promise<Team | null> {
    if (!id) return null;
    const log = logBase.extend('getTeam');
    const ids = id.toString();
    log.debug('getTeam %s', ids);
    const team = await this.loader.load(ids);
    // adresy a kontakty iba pre oprávnených (#289) – platí aj pre type resolvery (Registration.team …)
    if (!team || (await this.userGuard.canReadTeamDetails(id))) {
      return team;
    }
    return TeamMapper.toPublicTeam(team);
  }

  async getTeams(filter?: TeamFilterInput | null): Promise<Team[]> {
    // zoznam všetkých tímov s adresami iba pre admina (#289)
    if (!this.userGuard.isAdmin()) {
      return [];
    }
    filter = filter ?? {};
    const q: QueryFilter<TeamData> = {};
    if (!filter.includeInactive) {
      q.deletedOn = null;
    }
    if (filter.hasTags) {
      q.tagIds = { $all: filter.hasTags };
    }

    const teams = await teamRepository.find(q).sort({ name: 1 }).exec();
    return teams.map((t) => TeamMapper.toTeam(t));
  }

  async createTeam(input: CreateTeamInput): Promise<TeamPayload> {
    const log = logBase.extend('create');
    const currentUserId = this.context.user._id;

    const t: NewRecord<TeamData> = {
      name: input.name,
      tagIds: [],
      address: {
        name: input.orgName,
        street: input.street,
        city: input.city,
        zip: input.zip,
        countryCode: input.countryCode,
        contactName: input.contactName,
        email: input.email,
        phone: input.phone,
      },
      coachesIds: [currentUserId],
      createdOn: new Date(),
    };
    log.debug('creating team %o', t);
    const nu = await teamRepository.create(t);
    log.info('Created team %s %s', nu.name, nu._id.toString());
    return { team: TeamMapper.toTeam(nu) };
  }

  async updateTeam(id: ObjectId, input: UpdateTeamInput): Promise<TeamPayload> {
    await this.userGuard.require('Update team', this.userGuard.isAdmin(), () =>
      this.userGuard.isCoach(id),
    );

    const u = await teamRepository
      .findByIdAndUpdate(id, omitNulls(input, 'name', 'address'), { returnDocument: 'after' })
      .exec();
    return { team: TeamMapper.toTeam(u) };
  }

  async deleteTeam(id: ObjectId): Promise<Team | null> {
    await this.userGuard.require('Delete team', this.userGuard.isAdmin(), () =>
      this.userGuard.isCoach(id),
    );

    const u = await teamRepository
      .findByIdAndUpdate(
        id,
        { deletedOn: new Date(), deletedBy: this.context.user._id },
        { returnDocument: 'after' },
      )
      .exec();
    return TeamMapper.toTeam(u);
  }

  async undeleteTeam(id: ObjectId): Promise<Team | null> {
    await this.userGuard.require('Undelete team', this.userGuard.isAdmin(), () =>
      this.userGuard.isCoach(id),
    );

    const u = await teamRepository
      .findByIdAndUpdate(
        id,
        { $unset: { deletedOn: null, deletedBy: null } },
        { returnDocument: 'after' },
      )
      .exec();
    return TeamMapper.toTeam(u);
  }

  async getTeamsCoachedBy(coachId: ObjectId): Promise<Team[]> {
    await this.userGuard.require(
      'Get teams coached by',
      this.userGuard.isAdmin(),
      this.userGuard.isSelf(coachId),
    );

    const log = logBase.extend('getCoachedBy');
    const teams = await teamRepository.findTeamsCoachedByUser(coachId);
    log.debug('getCoachedBy %s %d', coachId.toString(), teams.length);
    return teams.filter((t) => !!t).map((t) => TeamMapper.toTeam(t));
  }

  async addCoachToTeam(teamId: ObjectId, username: string): Promise<Team | null> {
    await this.userGuard.require('Add coach to team', this.userGuard.isAdmin(), () =>
      this.userGuard.isCoach(teamId),
    );

    const u = await userRepository.findActiveByUsername(username);
    if (!u) {
      throw new Error('User not found');
    }
    const t = await teamRepository.findByIdAndUpdate(
      { _id: teamId },
      { $addToSet: { coachesIds: u._id } },
      { returnDocument: 'after' },
    );
    return TeamMapper.toTeam(t);
  }

  async removeCoachFromTeam(teamId: ObjectId, coachId: ObjectId): Promise<Team | null> {
    await this.userGuard.require('Remove coach from team', this.userGuard.isAdmin(), () =>
      this.userGuard.isCoach(teamId),
    );

    const t = await teamRepository.findByIdAndUpdate(
      { _id: teamId },
      { $pull: { coachesIds: coachId } },
      { returnDocument: 'after' },
    );
    return TeamMapper.toTeam(t);
  }

  async getTeamCoaches(teamId: ObjectId): Promise<User[]> {
    const log = logBase.extend('getTeamCoaches');
    const isAdmin = this.userGuard.isAdmin();
    const isCoach = await this.userGuard.isCoach(teamId);
    const isEvtMgr = await this.isTeamRegisteredOnEventManagedByLoggedInUser(teamId);
    log.debug(
      'team %s isAdmin=%s isCoach=%s isEvtMgr=%s',
      teamId.toString(),
      isAdmin,
      isCoach,
      isEvtMgr,
    );
    if (!(isAdmin || isCoach || isEvtMgr)) {
      return [];
    }

    const t = await this.getTeam(teamId);
    if (!t) {
      throw new Error('Team not found');
    }
    if (!t.coachesIds || t.coachesIds.length === 0) {
      return [];
    }
    const coaches = await Promise.all(
      t.coachesIds.map((c) => this.context.dataSources.user.getUser(c)),
    );
    return coaches.filter((c) => !!c);
  }

  async getTeamRegistrations(teamId: ObjectId): Promise<Registration[]> {
    if (!this.userGuard.isAdmin() && !(await this.userGuard.isCoach(teamId))) {
      return [];
    }

    const events = await registrationRepository.find({ teamId }).exec();
    return events.map((c) => RegistrationMapper.toRegistration(c));
  }

  async addTagsToTeam(teamId: ObjectId, tagIds: ObjectId[]): Promise<Team | null> {
    await this.userGuard.require('Add tags to team', this.userGuard.isAdmin());

    const t = await teamRepository.findByIdAndUpdate(
      { _id: teamId },
      { $addToSet: { tagIds } },
      { returnDocument: 'after' },
    );
    return TeamMapper.toTeam(t);
  }

  async removeTagsFromTeam(teamId: ObjectId, tagIds: ObjectId[]): Promise<Team | null> {
    await this.userGuard.require('Remove tags from team', this.userGuard.isAdmin());

    const t = await teamRepository.findByIdAndUpdate(
      { _id: teamId },
      { $pullAll: { tagIds: tagIds } },
      { returnDocument: 'after' },
    );
    return TeamMapper.toTeam(t);
  }

  async getTeamTags(teamId: ObjectId): Promise<Tag[]> {
    const log = logBase.extend('getTeamTags');
    log.debug('start', this.userGuard.isAdmin());
    if (!this.userGuard.isAdmin()) {
      return [];
    }
    const t = await this.getTeam(teamId);
    if (!t) {
      throw new Error('Team not found');
    }
    if (!t.tagIds || t.tagIds.length === 0) {
      return [];
    }

    const tags = await Promise.all(t.tagIds.map((c) => this.context.dataSources.tag.getTag(c)));

    return tags.filter((c): c is Tag => !!c && !c.deletedOn); // this filter should remove nulls caused by data incosistency
  }

  async isTeamRegisteredOnEventManagedByLoggedInUser(teamId: ObjectId): Promise<boolean> {
    return this.userGuard.isManagerOfTeam(teamId);
  }
}
