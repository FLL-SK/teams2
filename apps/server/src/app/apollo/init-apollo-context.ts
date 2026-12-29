import { ExpressContextFunctionArgument } from '@as-integrations/express5';
import { GraphQLError } from 'graphql';
import { FORBIDDEN_ERROR_CODE } from '@teams2/common';
import { userRepository } from '../models';
import { UserGuard } from '../utils/user-guard';
import { ApolloContext, ApolloContextDataSources, AuthProfileData } from './apollo-context';
import {
  EventDataSource,
  FileDataSource,
  InvoiceItemDataSource,
  NoteDataSource,
  ProgramDataSource,
  RegistrationDataSource,
  SettingsDataSource,
  TagDataSource,
  TeamDataSource,
  UserDataSource,
} from './datasources';
import { logger } from '@teams2/logger';
import { AuthUser } from '@teams2/auth-node';

/** bez platného používateľa sa požiadavka nevykoná (bežne ju odmietne už `/graphql` v `create-app.ts`) */
const notAuthenticated = () =>
  new GraphQLError('Not authorized', {
    extensions: { code: FORBIDDEN_ERROR_CODE, http: { status: 401 } },
  });

export async function initApolloContext(
  cfg: ExpressContextFunctionArgument,
): Promise<ApolloContext> {
  // nastavuje ho `passport.authenticate('jwt')` v create-app.ts
  const authUser = cfg.req.user as AuthUser | undefined;

  if (!authUser) {
    logger('apollo').error('No req.user');
    throw notAuthenticated();
  }

  const profileData: AuthProfileData = {
    email: authUser.username,
  };

  const user = await userRepository.findActiveByUsername(profileData.email);
  if (!user) {
    logger('apollo').error('User not found in DB');
    throw notAuthenticated();
  }

  const base: Omit<ApolloContext, 'dataSources'> = {
    user: { ...user.toObject() },
    userGuard: new UserGuard(user),
    userTimeZone: 'Europe/Bratislava',
    authProfileData: profileData,
  };

  // datasources dostanú ten istý objekt; `dataSources` sa doň doplnia nižšie, ešte pred prvým použitím
  const context = base as ApolloContext;
  const ds: ApolloContextDataSources = {
    user: new UserDataSource({ context }),
    event: new EventDataSource({ context }),
    team: new TeamDataSource({ context }),
    program: new ProgramDataSource({ context }),
    invoice: new InvoiceItemDataSource({ context }),
    file: new FileDataSource({ context }),
    registration: new RegistrationDataSource({ context }),
    tag: new TagDataSource({ context }),
    note: new NoteDataSource({ context }),
    settings: new SettingsDataSource({ context }),
  };

  context.dataSources = ds;

  return context;
}
