import {
  EventDataSource,
  RegistrationDataSource,
  FileDataSource,
  InvoiceItemDataSource,
  NoteDataSource,
  ProgramDataSource,
  TagDataSource,
  TeamDataSource,
  UserDataSource,
  SettingsDataSource,
} from './datasources';
import { UserDataNoPassword } from '../models';
import { UserGuard } from '../utils/user-guard';

export interface AuthProfileData {
  email: string;
}

export type ApolloContextDataSources = {
  user: UserDataSource;
  event: EventDataSource;
  registration: RegistrationDataSource;
  team: TeamDataSource;
  program: ProgramDataSource;
  invoice: InvoiceItemDataSource;
  file: FileDataSource;
  tag: TagDataSource;
  note: NoteDataSource;
  settings: SettingsDataSource;
};

export interface ApolloContext {
  user: UserDataNoPassword;
  userGuard: UserGuard;
  userTimeZone: string;
  dataSources: ApolloContextDataSources;
  authProfileData?: AuthProfileData;
}
