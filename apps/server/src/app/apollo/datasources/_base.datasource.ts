import { ApolloContext, ApolloContextDataSources } from '../apollo-context';
import { UserDataNoPassword } from '../../models';

import { UserGuard } from '../../utils/user-guard';

export class BaseDataSource {
  protected context: ApolloContext;
  protected userGuard: UserGuard;

  constructor(config: { context: ApolloContext }) {
    this.context = config.context;
    this.userGuard = config.context.userGuard;
    this._initialize();
  }

  /** prihlásený používateľ; bez prihlásenia vyhodí `notAuthorized` (#296) */
  protected get currentUser(): UserDataNoPassword {
    return this.context.user ?? this.userGuard.notAuthorized();
  }

  /** ostatné datasources požiadavky – do kontextu sa doplnia až po vytvorení (`initApolloContext`) */
  protected get dataSources(): ApolloContextDataSources {
    if (!this.context.dataSources) {
      throw new Error('Kontext požiadavky nemá datasources.');
    }
    return this.context.dataSources;
  }

  protected _initialize() {
    // override this method to initialize the data source
  }
}
