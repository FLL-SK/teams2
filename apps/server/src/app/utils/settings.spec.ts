const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../models', () => ({ settingsRepository: { get } }));

import { getAppSettings, initSettingsLoader } from './settings';

describe('getAppSettings (#296)', () => {
  beforeEach(() => initSettingsLoader());

  it('vráti nastavenia ako obyčajný objekt', async () => {
    get.mockResolvedValue({ toObject: () => ({ sysEmail: 'admin@example.com' }) });
    await expect(getAppSettings()).resolves.toEqual({ sysEmail: 'admin@example.com' });
  });

  it('chýbajúce nastavenia ohlási zrozumiteľnou chybou', async () => {
    get.mockResolvedValue(null);
    await expect(getAppSettings()).rejects.toThrow('Nastavenia aplikácie v databáze neexistujú.');
  });
});
