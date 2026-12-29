import { Schema, model, Model, Document } from 'mongoose';
import { DeleteResult, ObjectId } from 'mongodb';
import { AddressData, addressSchema } from './address.model';

const Types = Schema.Types;

export interface SettingsData {
  _id: ObjectId;
  appLogoUrl?: string | null;
  organization: AddressData;
  sysEmail?: string | null; // email for system messages e.g. new signup
  billingEmail?: string | null; // email for billing related messages
  emailFrom?: string | null; // email from which the system sends emails
  privacyPolicyUrl?: string | null;
}

export type SettingsDocument = Document<unknown, unknown, SettingsData> & SettingsData;

export interface SettingsModel extends Model<SettingsData> {
  clean(): Promise<DeleteResult>; // remove all docs from repo
  get(): Promise<SettingsDocument | null>;
  put(data: Partial<SettingsData>): Promise<SettingsDocument | null>;
}

const schema = new Schema<SettingsData, SettingsModel>({
  appLogoUrl: { type: Types.String },
  organization: { type: addressSchema, required: true },
  sysEmail: { type: Types.String },
  billingEmail: { type: Types.String },
  emailFrom: { type: Types.String },
  privacyPolicyUrl: { type: Types.String },
});

schema.static('clean', function () {
  return this.deleteMany().exec();
});

schema.static('get', function () {
  return this.findOne({}).exec();
});

schema.static('put', function (data: Partial<SettingsData>) {
  return this.findOneAndUpdate({}, data, { returnDocument: 'after' }).exec();
});

export const settingsRepository = model<SettingsData, SettingsModel>('Setting', schema);
