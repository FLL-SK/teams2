import Dataloader from 'dataloader';
import { ObjectId } from 'mongodb';
import type { Model } from 'mongoose';

import { ApolloContext } from '../apollo-context';

import { UserGuard } from '../../utils/user-guard';

export class BaseDataSource {
  protected context: ApolloContext;
  protected userGuard: UserGuard;

  constructor(config: { context: ApolloContext }) {
    this.context = config.context;
    this.userGuard = config.context.userGuard;
    this._initialize();
  }

  protected _initialize() {
    // override this method to initialize the data source
  }
}

export type ByIdLoader<T> = Dataloader<string, T | null, string>;

/** DataLoader záznamov podľa ID; neexistujúci záznam je `null` (#299) */
export function createByIdLoader<TData extends { _id: ObjectId }, T>(
  repository: Pick<Model<TData>, 'find'>,
  mapper: (record: TData) => T,
): ByIdLoader<T> {
  return new Dataloader(async (ids: readonly string[]) => {
    const records = await repository.find({ _id: { $in: ids } }).exec();
    const byId = new Map(records.map((r) => [r._id.toString(), r]));
    return ids.map((id) => {
      const record = byId.get(id);
      return record ? mapper(record) : null;
    });
  });
}
