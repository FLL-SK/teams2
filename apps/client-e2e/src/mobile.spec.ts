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
