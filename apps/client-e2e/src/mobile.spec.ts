import { expect, Page, test } from '@playwright/test';
import { mockApi } from './support/mock-api';

// Mobilné rozloženie (#265) – horná lišta s výsuvným menu a obsah, ktorý nepretŕča mimo obrazovky.

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const USER = { id: '6abe44940f366db7e0149100', username: 'jana.novakova.trenerka@example.com' };

const user = {
  __typename: 'User',
  id: USER.id,
  username: USER.username,
  firstName: 'Jana',
  lastName: 'Nováková',
  phone: '0905123456',
  createdOn: '2026-01-01T00:00:00.000Z',
  deletedOn: null,
  lastLoginOn: null,
  gdprAcceptedOn: '2026-01-01T00:00:00.000Z',
  isAdmin: false,
  isSuperAdmin: false,
  coachingTeams: [],
  managingEvents: [],
  managingPrograms: [],
};

const openProfile = async (page: Page) => {
  await mockApi(page, {
    user: USER,
    graphql: {
      getUser: () => ({ getUser: user }),
      getUserProfile: () => ({ getUser: user }),
      getEvents: () => ({ getEvents: [] }),
    },
  });
  await page.goto(`/profile/${USER.id}`);
  await expect(page.getByText('Nováková', { exact: true })).toBeVisible();
};

/** viditeľné prvky, ktorých pravý okraj je mimo obrazovky */
const overflowing = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.right > document.documentElement.clientWidth + 1;
      })
      .map((e) => `${e.tagName} ${e.textContent?.slice(0, 40)}`),
  );

test('obsah detailu aj dialógu sa zmestí na obrazovku telefónu', async ({ page }) => {
  await openProfile(page);
  await expect(page.getByText(USER.username)).toBeInViewport({ ratio: 1 });
  expect(await overflowing(page)).toEqual([]);

  await page.getByRole('button', { name: 'Upraviť profil' }).click();
  await expect(page.getByRole('button', { name: 'Uložiť' })).toBeVisible();
  expect(await overflowing(page)).toEqual([]);
});

test('menu sa na telefóne otvorí z hornej lišty a po výbere sa zavrie', async ({ page }) => {
  await openProfile(page);
  await expect(page.getByRole('button', { name: 'Turnaje' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Otvoriť menu' }).click();
  await page.getByRole('button', { name: 'Turnaje' }).click();

  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByRole('button', { name: 'Turnaje' })).toHaveCount(0);
  await expect(page.getByText('Turnaje', { exact: true })).toBeVisible();
});

/** dvojice textov, ktoré sa na obrazovke prekrývajú */
const overlapping = (page: Page) =>
  page.evaluate(() => {
    const texts = [...document.querySelectorAll('body span')]
      .filter((e) => e.children.length === 0 && e.textContent?.trim())
      .map((e) => ({ text: e.textContent, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0);
    return texts.flatMap((a, i) =>
      texts
        .slice(i + 1)
        .filter(
          (b) =>
            Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 &&
            Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 4,
        )
        .map((b) => `${a.text} × ${b.text}`),
    );
  });

const TEAM_ID = '6abe44940f366db7e0149001';
const PROGRAM_ID = '6abe44940f366db7e0149300';
const EVENT_ID = '6abe44940f366db7e0149400';
const FILE_NAME = 'pravidla_a_hodnotiace_harky_challenge_2026_2027_finalna_verzia.pdf';

const address = (id: string) => ({
  __typename: 'Address',
  id,
  name: 'Základná škola s materskou školou Lipová',
  street: 'Lipová 5',
  city: 'Banská Bystrica',
  zip: '97401',
  countryCode: 'SK',
  companyNumber: null,
  vatNumber: null,
  taxNumber: null,
  contactName: 'Jana Nováková',
  phone: '0905123456',
  email: USER.username,
});

const program = {
  __typename: 'Program',
  id: PROGRAM_ID,
  name: 'FIRST LEGO League Challenge 2026/2027',
  description: null,
  logoUrl: null,
  color: '#ff0000',
  conditions: null,
  startDate: '2026-09-01T00:00:00.000Z',
  endDate: '2099-06-30T00:00:00.000Z',
  maxTeams: null,
  maxTeamSize: 10,
  teamRegSequence: null,
  group: null,
  regTypesAllowed: ['NORMAL'],
  managersIds: [],
  deletedOn: null,
  deletedBy: null,
  invoiceItems: [
    {
      __typename: 'InvoiceItem',
      id: 'item-1',
      lineNo: 1,
      text: 'Štartovný poplatok za tím',
      note: 'splatný pred turnajom',
      unitPrice: 150,
      quantity: 2,
      public: true,
    },
  ],
};

const event = {
  __typename: 'Event',
  id: EVENT_ID,
  name: 'Regionálny turnaj Banská Bystrica',
  programId: PROGRAM_ID,
  maxTeams: 12,
  date: '2099-01-08T00:00:00.000Z',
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
  registrationsCount: 3,
  ownFeesAllowed: false,
  inheritProgramFees: true,
  program,
  managers: [],
  invoiceItems: [],
  invitedTeams: [],
};

const registration = {
  __typename: 'Registration',
  id: 'reg-1',
  teamId: TEAM_ID,
  teamNo: null,
  programId: PROGRAM_ID,
  eventId: null,
  billTo: address('reg-bill'),
  shipTo: address('reg-ship'),
  createdOn: '2026-10-01T00:00:00.000Z',
  createdBy: USER.id,
  confirmedOn: '2026-10-02T00:00:00.000Z',
  confirmedBy: USER.id,
  canceledOn: null,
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
  event: null,
  program,
  invoiceItems: [],
};

const team = {
  __typename: 'Team',
  id: TEAM_ID,
  name: 'Lipovské robotické žabky',
  address: address('team-address'),
  createdOn: '2026-01-01T00:00:00.000Z',
  deletedOn: null,
  deletedBy: null,
  coachesIds: [USER.id],
  shipTo: address('team-ship'),
  useBillTo: false,
  billTo: address('team-bill'),
  tags: [],
  coaches: [user],
  registrations: [registration],
};

const mockCoach = (page: Page) =>
  mockApi(page, {
    user: USER,
    graphql: {
      getUser: () => ({ getUser: { ...user, coachingTeams: [team] } }),
      getEvents: () => ({ getEvents: [event] }),
      getEvent: () => ({ getEvent: event }),
      getRegisteredTeams: () => ({ getRegisteredTeams: [] }),
      getTeam: () => ({ getTeam: team }),
      getRegistrationFiles: () => ({
        getRegistrationFiles: [
          {
            __typename: 'File',
            id: 'file-1',
            name: FILE_NAME,
            size: 1500000,
            type: 'programDoc',
            contentType: 'application/pdf',
            updatedOn: '2026-10-01T00:00:00.000Z',
            url: 'http://localhost/file',
          },
        ],
      }),
    },
  });

test.describe('obrazovky trénera – údaje sa na telefóne neprekrývajú', () => {
  // najužší bežný telefón
  test.use({ viewport: { width: 360, height: 740 } });

  test('zoznam turnajov', async ({ page }) => {
    await mockCoach(page);
    await page.goto('/events');
    await expect(page.getByText(event.name)).toBeVisible();
    await expect(page.getByText('Tímy: 3/12')).toBeVisible();
    expect(await overflowing(page)).toEqual([]);
    expect(await overlapping(page)).toEqual([]);
  });

  test('poplatky v detaile turnaja', async ({ page }) => {
    await mockCoach(page);
    await page.goto(`/event/${EVENT_ID}`);
    await expect(page.getByText('2 × 150')).toBeVisible();
    await expect(page.getByText('300', { exact: true })).toBeVisible();
    expect(await overflowing(page)).toEqual([]);
    expect(await overlapping(page)).toEqual([]);
  });

  test('tím so súbormi na stiahnutie a trénermi', async ({ page }) => {
    await mockCoach(page);
    await page.goto(`/team/${TEAM_ID}`);
    await expect(page.getByText(FILE_NAME)).toBeVisible();
    expect(await overflowing(page)).toEqual([]);
    expect(await overlapping(page)).toEqual([]);
  });
});

test.describe('zoznamy administrátora – karty na telefóne', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  const TEAM_COUNT = 40;
  const admin = { ...user, isAdmin: true };
  const tag = { __typename: 'Tag', id: 'tag-1', label: 'Škola', color: 'TC5', deletedOn: null };
  // každý tretí tím má štítok – karty majú rôznu výšku
  const teams = Array.from({ length: TEAM_COUNT }, (_, i) => ({
    ...team,
    id: `team-${i}`,
    name: `Tím ${String(i).padStart(2, '0')} s veľmi dlhým názvom z Banskej Bystrice`,
    tags: i % 3 === 0 ? [tag] : [],
    // ten istý používateľ musí byť všade rovnaký, inak ho cache klienta prepíše
    coaches: [admin],
  }));
  const registrations = teams.map((t, i) => ({
    ...registration,
    id: `reg-${i}`,
    teamId: t.id,
    team: t,
    eventId: EVENT_ID,
    event,
    confirmedOn: i % 2 === 0 ? registration.confirmedOn : null,
  }));

  const mockAdmin = (page: Page, programRegistrations: object[] = registrations) =>
    mockApi(page, {
      user: USER,
      graphql: {
        getUser: () => ({ getUser: admin }),
        getUsers: () => ({ getUsers: [admin] }),
        getTeams: () => ({ getTeams: teams }),
        getTags: () => ({ getTags: [tag] }),
        getPrograms: () => ({ getPrograms: [] }),
        getProgram: () => ({
          getProgram: {
            ...program,
            regCount: TEAM_COUNT,
            regUnconfirmed: 0,
            regNotInvoiced: 0,
            regUnpaid: 0,
            regNotShipped: 0,
            regSetCount: 0,
            teamsInvolved: 0,
            events: [],
            managers: [],
          },
        }),
        getProgramRegistrations: () => ({ getProgramRegistrations: programRegistrations }),
      },
    });

  const expectReadable = async (page: Page) => {
    expect(await overflowing(page)).toEqual([]);
    expect(await overlapping(page)).toEqual([]);
  };

  test('tímy a používatelia', async ({ page }) => {
    await mockAdmin(page);
    await page.goto('/teams');
    await expect(page.getByText('Tím 00')).toBeVisible();
    await expectReadable(page);

    await page.goto('/users');
    await expect(page.getByText('Jana Nováková · 0905123456')).toBeVisible();
    await expectReadable(page);
  });

  test('registrácie – karty, ponuka akcií a hromadné štítky', async ({ page }) => {
    await mockAdmin(page);
    await page.goto(`/registrations?p=${PROGRAM_ID}&rt=event`);
    await expect(page.getByText('Tím 00')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Registrácia potvrdená' }).first()).toBeVisible();
    await expectReadable(page);

    await page.getByRole('button', { name: 'Ďalšie akcie' }).click();
    await page.getByRole('menuitem', { name: 'Hromadné štítky' }).click();
    await expect(page.getByRole('button', { name: 'Pridaj štítky vybraným tímom' })).toBeVisible();
    await expect(page.getByRole('checkbox').first()).toBeAttached();
    await expectReadable(page);
  });

  test('registrácie do programu – prepínač tímov bez registrácie na turnaj (#335)', async ({
    page,
  }) => {
    await mockAdmin(page, [
      ...registrations.map((r) => ({ ...r, eventId: null, event: null })),
      { ...registrations[0], id: 'reg-event' },
    ]);
    await page.goto(`/registrations?p=${PROGRAM_ID}&rt=prog`);
    await expect(page.getByText('Tím 00')).toBeVisible();
    await expect(
      page.getByRole('img', { name: `Registrácia na turnaj: ${event.name}` }),
    ).toBeVisible();
    await expectReadable(page);

    await page.getByRole('button', { name: 'Iba tímy bez registrácie na turnaj' }).click();
    await expect(page.getByText('Tím 00')).toHaveCount(0);
    await expect(page.getByText('Tím 01')).toBeVisible();
    await expectReadable(page);
  });

  test('po otočení telefónu sa výšky kariet prepočítajú', async ({ page }) => {
    await mockAdmin(page);
    // na šírku je to rozloženie pre počítač s nižšími riadkami
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(`/registrations?p=${PROGRAM_ID}&rt=event`);
    await expect(page.getByText('Tím 00')).toBeVisible();

    await page.setViewportSize({ width: 360, height: 740 });
    await expect(page.getByRole('img', { name: 'Registrácia potvrdená' }).first()).toBeVisible();
    await expectReadable(page);
  });
});
