import { Schema, model, Model, Document, ProjectionType, QueryFilter } from 'mongoose';
import { DeleteResult, ObjectId } from 'mongodb';

const Types = Schema.Types;

export const RegistrationTypeArray = ['NORMAL', 'CLASS_PACK'] as const;
export type RegistrationType = (typeof RegistrationTypeArray)[number];

export interface ProgramData {
  _id: ObjectId;
  name: string;
  description?: string | null;
  logoUrl?: string | null;
  color?: string | null;
  conditions?: string | null;
  startDate: Date;
  endDate: Date;
  maxTeams?: number | null;
  maxTeamSize?: number | null;
  /** Team registration sequence. Will be increased with every team registration */
  teamRegSequence: number;
  group?: string | null;

  managersIds: ObjectId[];

  deletedOn?: Date | null;
  deletedBy?: ObjectId | null;

  classPackEnabled?: boolean | null;
  regTypesAllowed: RegistrationType[];
}

export type ProgramDocument = Document<unknown, unknown, ProgramData> & ProgramData;

interface ProgramFilter {
  isActive?: boolean | null;
}

export interface ProgramModel extends Model<ProgramData> {
  clean(): Promise<DeleteResult>; // remove all docs from repo
  findProgramsManagedByUser(
    userId: ObjectId,
    projection?: ProjectionType<ProgramData>,
  ): Promise<ProgramDocument[]>;
  findPrograms(
    filter: ProgramFilter,
    projection?: ProjectionType<ProgramData>,
  ): Promise<ProgramDocument[]>;
  incrementTeamRegSequence(programId: ObjectId): Promise<number>;
}

const schema = new Schema<ProgramData, ProgramModel>(
  {
    name: { type: Types.String, required: true },
    description: { type: Types.String },
    logoUrl: { type: Types.String },
    color: { type: Types.String },
    conditions: { type: Types.String },
    teamRegSequence: { type: Types.Number, default: 1 },
    maxTeams: { type: Types.Number },
    maxTeamSize: { type: Types.Number },
    managersIds: [{ type: Types.ObjectId, ref: 'User', default: [] }],
    group: { type: Types.String },

    classPackEnabled: { type: Types.Boolean, default: false },
    regTypesAllowed: { type: [Types.String], default: ['NORMAL'], enum: RegistrationTypeArray },

    startDate: { type: Types.Date, required: true },
    endDate: { type: Types.Date, required: true },

    deletedOn: { type: Types.Date },
    deletedBy: { type: Types.ObjectId, ref: 'User' },
  },
  { collation: { locale: 'sk', strength: 1 } },
);

schema.index({ name: 1 }, { unique: true });
schema.index({ managersIds: 1 });

schema.static('clean', function () {
  return this.deleteMany().exec();
});

schema.static('incrementTeamRegSequence', async function (programId: ObjectId) {
  const program = await this.findOneAndUpdate(
    { _id: programId },
    { $inc: { teamRegSequence: 1 } },
    { returnDocument: 'after' },
  ).exec();
  if (!program) {
    throw new Error(`Program not found: ${programId}`);
  }

  return program.teamRegSequence;
});

schema.static(
  'findProgramsManagedByUser',
  function (userId: ObjectId, projection?: ProjectionType<ProgramData>) {
    return this.find({ managersIds: userId, deletedOn: null }, projection).exec();
  },
);

schema.static(
  'findPrograms',
  function (filter: ProgramFilter, projection?: ProjectionType<ProgramData>) {
    let q: QueryFilter<ProgramData> = {};
    if (filter.isActive) {
      q = { ...q, startDate: { $lt: new Date() }, endDate: { $gte: new Date() }, deletedOn: null };
    }
    return this.find(q, projection).sort({ group: 1, startDate: -1 }).exec();
  },
);

export const programRepository = model<ProgramData, ProgramModel>('Program', schema);
