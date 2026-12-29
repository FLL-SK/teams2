import { ProgramData } from '../../models';
import { Product, Program } from '../../_generated/graphql';
import { MapperOutput } from './mapper-output';

function toProgram(program: ProgramData): Program;
function toProgram(program: ProgramData | null | undefined): Program | null;
function toProgram(program: ProgramData | null | undefined): Program | null {
  if (!program) {
    return null;
  }
  const u: MapperOutput<Program> = {
    id: program._id,

    name: program.name,
    description: program.description ?? null,

    logoUrl: program.logoUrl ?? null,
    color: program.color ?? null,

    conditions: program.conditions ?? null,

    startDate: program.startDate,
    endDate: program.endDate,

    maxTeams: program.maxTeams ?? null,
    maxTeamSize: program.maxTeamSize ?? null,
    teamRegSequence: program.teamRegSequence,

    group: program.group ?? null,
    regTypesAllowed: program.regTypesAllowed,

    managersIds: program.managersIds ?? [],

    deletedOn: program.deletedOn ?? null,
    deletedBy: program.deletedBy ?? null,

    invoiceItems: [],
    managers: [],
    events: [],
    registrations: [],

    regCount: 0,
    regUnconfirmed: 0,
    regNotInvoiced: 0,
    regUnpaid: 0,
    regNotShipped: 0,
    regSetCount: 0,
    teamsInvolved: 0,
  };
  return u;
}

function toProduct(program: Program): Product;
function toProduct(program: Program | null | undefined): Product | null;
function toProduct(program: Program | null | undefined): Product | null {
  if (!program) {
    return null;
  }
  const u: MapperOutput<Product> = {
    id: program.id,
    type: 'PROGRAM',
    name: program.name,
    group: program.group ?? '',
    note: null,
    price: 0,
  };
  return u;
}

export const ProgramMapper = { toProgram, toProduct };
