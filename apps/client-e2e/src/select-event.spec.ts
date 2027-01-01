import { expect, Page, test } from '@playwright/test';
import { mockApi } from './support/mock-api';

/** #241 – tím môže mať v programe iba jeden turnaj, ktorý sa ešte neodohral */
const TEAM_ID = '6abe44940f366db7e0149001';
const PROGRAM_ID = '6abe44940f366db7e0149300';
const USER = { id: '6abe44940f366db7e0149100', username: 'trener@example.com' };
const NOTICE = 'Tím je už registrovaný na iný turnaj';

const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

const address = (id: string) => ({
  __typename: 'Address',
  id,
  name: 'Testovací tím',
  street: 'Ulica 1',
  city: 'Bratislava',
  zip: '81101',
  countryCode: 'SK',
  companyNumber: null,
  vatNumber: null,
  taxNumber: null,
  contactName: 'Kontakt',
  phone: '0900000000',
  email: 'kontakt@example.com',
});

const program = {
  __typename: 'Program',
  id: PROGRAM_ID,
  name: 'Program 1',
  description: null,
  logoUrl: null,
  color: null,
  conditions: null,
  startDate: inDays(-60),
  endDate: inDays(200),
  maxTeams: null,
  maxTeamSize: 10,
  teamRegSequence: null,
  group: null,
  regTypesAllowed: ['NORMAL'],
  managersIds: [],
  deletedOn: null,
  deletedBy: null,
  regCount: 0,
  regUnconfirmed: 0,
  regNotInvoiced: 0,
  regUnpaid: 0,
  regNotShipped: 0,
  regSetCount: 0,
  teamsInvolved: 0,
  events: [],
  managers: [],
  invoiceItems: [],
};

const event = (id: string, name: string, date: string) => ({
  __typename: 'Event',
  id,
  name,
  programId: PROGRAM_ID,
  maxTeams: null,
  date,
  registrationEnd: null,
  invitationOnly: false,
  invitedTeamsIds: [],
  managersIds: [],
  foodOrderDeadline: null,
  foodOrderEnabled: false,
  foodTypes: [],
  deletedOn: null,
  deletedBy: null,
  archivedOn: null,
  archivedBy: null,
  conditions: null,
  registrationsCount: 0,
  ownFeesAllowed: false,
  inheritProgramFees: false,
  program,
});

const registeredEvent = event('event-1', 'Turnaj Bratislava', inDays(10));
const otherEvent = event('event-2', 'Turnaj Košice', inDays(20));

const registration = (canceledOn: string | null) => ({
  __typename: 'Registration',
  id: 'reg-1',
  teamId: TEAM_ID,
  teamNo: null,
  programId: PROGRAM_ID,
  eventId: registeredEvent.id,
  billTo: address('addr-reg-bill'),
  shipTo: address('addr-reg-ship'),
  createdOn: inDays(-5),
  createdBy: USER.id,
  confirmedOn: null,
  confirmedBy: null,
  canceledOn,
  canceledBy: null,
  invoiceIssuedOn: null,
  invoiceSentOn: null,
  invoiceNote: null,
  invoiceRef: null,
  paidOn: null,
  shipmentGroup: null,
  shippedOn: null,
  girlCount: 0,
  boyCount: 0,
  coachCount: 0,
  sizeConfirmedOn: null,
  type: 'NORMAL',
  impactedChildrenCount: 0,
  impactedTeamCount: 0,
  setCount: 0,
  foodOrder: null,
  event: registeredEvent,
  program,
  invoiceItems: [],
});

/** prejde sprievodcom registrácie až na výber turnaja */
async function openEventSelection(
  page: Page,
  { isAdmin = false, canceledOn = null }: { isAdmin?: boolean; canceledOn?: string | null } = {},
) {
  const team = {
    __typename: 'Team',
    id: TEAM_ID,
    name: 'Testovací tím',
    address: address('addr-team'),
    createdOn: inDays(-100),
    deletedOn: null,
    deletedBy: null,
    coachesIds: [USER.id],
    shipTo: address('addr-team-ship'),
    useBillTo: false,
    billTo: address('addr-team-bill'),
    tags: [],
    coaches: [],
    registrations: [registration(canceledOn)],
  };
  const user = {
    __typename: 'User',
    id: USER.id,
    username: USER.username,
    firstName: 'Tréner',
    lastName: 'Test',
    phone: '0900000000',
    deletedOn: null,
    lastLoginOn: null,
    gdprAcceptedOn: inDays(-100),
    isAdmin,
    isSuperAdmin: false,
    coachingTeams: isAdmin ? [] : [team],
    managingEvents: [],
    managingPrograms: [],
  };
  await mockApi(page, {
    user: USER,
    graphql: {
      getUser: () => ({ getUser: user }),
      getTeam: () => ({ getTeam: team }),
      getProgram: () => ({ getProgram: program }),
      getEvent: () => ({
        getEvent: { ...otherEvent, managers: [], invoiceItems: [], invitedTeams: [] },
      }),
      getEvents: () => ({ getEvents: [registeredEvent, otherEvent] }),
    },
  });

  await page.goto(`/register-event?teamId=${TEAM_ID}&programId=${PROGRAM_ID}`);
  await expect(page.getByText('vyberiete turnaj')).toBeVisible();
  await page.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(page.getByText('Vyberte turnaj na ktorý sa chcete registrovať:')).toBeVisible();
  await expect(page.getByText(otherEvent.name)).toBeVisible();
}

/** vyberie druhý turnaj (bez poplatkov) a pokračuje rovno na kontrolu údajov (#339) */
async function selectOtherEvent(page: Page) {
  await page.getByText(otherEvent.name).click();
  await page.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(page.getByText('Vyberte turnaj na ktorý sa chcete registrovať:')).toHaveCount(0);
  await expect(page.getByText('Skontrolujte zadané údaje.')).toBeVisible();
  await expect(page.getByText('Fakturačná adresa')).toHaveCount(0);
}

test.describe('výber turnaja – jeden neodohraný turnaj v programe #241', () => {
  test('tréner nevyberie ďalší turnaj, kým má tím registráciu na budúci', async ({ page }) => {
    await openEventSelection(page);

    await expect(page.getByText(NOTICE)).toHaveCount(1);
    await expect(page.getByText('Na tento turnaj sa nedá registrovať.')).toHaveCount(2);
    await page.getByText(otherEvent.name).click();
    await expect(page.getByRole('button', { name: 'Pokračovať' })).toBeDisabled();
  });

  test('po zrušení registrácie tréner turnaj vyberie', async ({ page }) => {
    await openEventSelection(page, { canceledOn: inDays(-1) });

    await expect(page.getByText(NOTICE)).toHaveCount(0);
    await selectOtherEvent(page);
  });

  test('admin vyberie aj ďalší turnaj', async ({ page }) => {
    await openEventSelection(page, { isAdmin: true });

    await expect(page.getByText(NOTICE)).toHaveCount(0);
    await selectOtherEvent(page);
  });
});
