import { BaseDataSource } from './_base.datasource';
import { fireAndForget } from '../../utils/fire-and-forget';
import { UserData, userRepository } from '../../models';
import { UpdateUserInput, UserPayload, User, UserFilterInput } from '../../_generated/graphql';
import { UserMapper } from '../mappers';
import { ObjectId } from 'mongodb';
import { QueryFilter } from 'mongoose';
import Dataloader from 'dataloader';
import { logger } from '@teams2/logger';
import { MIN_PASSWORD_LENGTH, validateEmail, validatePassword } from '@teams2/common';
import {
  emailUserAcceptedGdprToAdmin,
  emailUsernameChanged,
  emailUserRejectedGdprToAdmin,
} from '../../utils/emails';

const logBase = logger('DS:User');

export class UserDataSource extends BaseDataSource {
  declare private loader: Dataloader<string, User | null, string>;

  protected override _initialize() {
    this.loader = new Dataloader(this.loaderFn.bind(this));
  }

  private async loaderFn(ids: readonly string[]): Promise<(User | null)[]> {
    const oids = ids.map((id) => new ObjectId(id));
    const rec = await userRepository.find({ _id: { $in: ids } }).exec();
    const data = oids.map((id) => rec.find((e) => e._id.equals(id)) ?? null);
    return data.map((r) => UserMapper.toUser(r));
  }

  async getUser(id: ObjectId | null | undefined): Promise<User | null> {
    if (!id) return null;
    const log = logBase.extend('getUser');
    log.debug('id: %s', id);
    const u = await this.loader.load(id.toString());
    // e-mail a telefón iba pre oprávnených (#289) – platí aj pre type resolvery (Team.coaches …)
    if (!u || (await this.userGuard.canReadUserContact(id))) {
      return u;
    }
    return UserMapper.toPublicUser(u);
  }

  async getUsers(filter?: UserFilterInput | null): Promise<User[]> {
    await this.userGuard.require('Get users', this.userGuard.isAdmin());

    const q: QueryFilter<UserData> = {};
    if (filter) {
      const { includeInactive } = filter;

      if (!includeInactive) {
        q.deletedOn = null;
      }
    }
    const users = await userRepository.find(q).sort({ username: 1 }).lean().exec();
    return users.map((r) => UserMapper.toUser(r));
  }

  async updateUser(id: ObjectId, input: UpdateUserInput): Promise<UserPayload> {
    await this.userGuard.require(
      'Update user',
      this.userGuard.isAdmin(),
      this.userGuard.isSelf(id),
    );

    const u: Partial<UserData> = {
      // `null` meno vymaže
      firstName: input.firstName === null ? '' : input.firstName,
      lastName: input.lastName === null ? '' : input.lastName,
      phone: input.phone,
    };

    const user = await userRepository.findById(id).lean().exec();
    if (!user) {
      throw new Error('User not found');
    }

    if (input.gdprAccepted && !user.gdprAcceptedOn) {
      u.gdprAcceptedOn = new Date();
      u.gdprDeclinedOn = null;
    }
    // zmena username (= prihlasovací e-mail) iba adminom a iba na platný e-mail (#280);
    // JWT nesie username, takže zmena by používateľovi zneplatnila prihlásenie
    const newUsername =
      input.username && input.usernameOverride && input.username !== user.username
        ? input.username
        : null;
    if (newUsername) {
      await this.userGuard.require('Change username', this.userGuard.isAdmin());
      if (!validateEmail(newUsername)) {
        throw new Error('Username shall be valid email address.');
      }
      u.username = newUsername;
    }

    const nu = await userRepository
      .findOneAndUpdate({ _id: id }, u, { returnDocument: 'after' })
      .lean()
      .exec();

    if (!nu) {
      throw new Error('User not found');
    }
    if (input.gdprAccepted && !user.gdprAcceptedOn) {
      emailUserAcceptedGdprToAdmin(nu.username);
    }
    if (newUsername) {
      fireAndForget(
        emailUsernameChanged(user.username, nu.username, this.userGuard.userName, nu._id),
        'emailUsernameChanged',
      );
    }

    return { user: UserMapper.toUser(nu) };
  }

  async deleteUser(id: ObjectId): Promise<User | null> {
    await this.userGuard.require('Delete user', this.userGuard.isAdmin());
    const u = await userRepository
      .findByIdAndUpdate(
        id,
        { deletedOn: new Date(), deletedBy: this.context.user._id },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    return UserMapper.toUser(u);
  }

  async undeleteUser(id: ObjectId): Promise<User | null> {
    await this.userGuard.require('Undelete user', this.userGuard.isAdmin());
    const u = await userRepository
      .findByIdAndUpdate(
        id,
        { $unset: { deletedOn: null, deletedBy: null } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    return UserMapper.toUser(u);
  }

  async changePassword(id: ObjectId, password: string): Promise<User | null> {
    await this.userGuard.require(
      'Change password',
      this.userGuard.isAdmin(),
      this.userGuard.isSelf(id),
    );
    if (!validatePassword(password)) {
      throw new Error(`Heslo musí mať aspoň ${MIN_PASSWORD_LENGTH} znakov.`);
    }
    // cez save() – hook pre('save') heslo zahashuje a nastaví passwordChangedOn (#281)
    const u = await userRepository.findById(id).exec();
    if (!u) {
      return null;
    }
    u.password = password;
    await u.save();
    return UserMapper.toUser(u.toObject());
  }

  async setAdmin(id: ObjectId, isAdmin: boolean): Promise<User | null> {
    await this.userGuard.require('Set admin', this.userGuard.isSuperAdmin());
    const u = await userRepository.findByIdAndUpdate(id, { isAdmin }).lean().exec();
    return UserMapper.toUser(u);
  }

  async declineGdpr(id: ObjectId): Promise<User | null> {
    await this.userGuard.require('Decline GDPR', this.userGuard.isSelf(id));
    const u = await userRepository
      .findOneAndUpdate(
        { _id: id, gdprDeclinedOn: null },
        { gdprDeclinedOn: new Date() },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (!u) {
      // už odmietnuté skôr – bez zmeny a bez ďalšieho e-mailu
      return this.getUser(id);
    }
    emailUserRejectedGdprToAdmin(u.username);
    return UserMapper.toUser(u);
  }
}
