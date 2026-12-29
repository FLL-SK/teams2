const { sendEmail, msgFromTemplate } = vi.hoisted(() => ({
  sendEmail: vi.fn(async () => undefined),
  msgFromTemplate: vi.fn(async (_title: string, text: string) => text),
}));
vi.mock('./mailer', () => ({ sendEmail }));
vi.mock('./messages', () => ({ msgFromTemplate, msgPasswordReset: vi.fn() }));

const { getAppSettings, teamById, eventById, userFind } = vi.hoisted(() => ({
  getAppSettings: vi.fn(),
  teamById: vi.fn(),
  eventById: vi.fn(),
  userFind: vi.fn(),
}));
vi.mock('./settings', () => ({ getAppSettings }));
vi.mock('../models', () => {
  const query = (fn: (...args: unknown[]) => unknown) => (id: unknown) => ({
    lean: () => ({ exec: async () => fn(id) }),
  });
  return {
    teamRepository: { findById: query(teamById) },
    eventRepository: { findById: query(eventById) },
    userRepository: { find: query(userFind) },
  };
});

import { ObjectId } from 'mongodb';
import type { RegistrationData } from '../models';
import {
  emailEventChangedToCoach,
  emailFoodOrderUpdated,
  emailMessage,
  emailUserSignupToAdmin,
} from './emails';

const flush = () => new Promise((r) => setTimeout(r, 10));

describe('e-maily (#285)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('emailEventChangedToCoach obsahuje úvod, zmenu aj odkaz na turnaj', async () => {
    emailEventChangedToCoach({
      emails: ['coach@example.com'],
      eventName: 'Turnaj BA',
      programName: 'FLL',
      teamName: 'Tím 1',
      eventUrl: 'https://tms.example.com/event/1',
      change: 'Zmena dátumu',
    });
    await flush();
    const text = msgFromTemplate.mock.calls[0][1];
    expect(text).toContain('Turnaj Turnaj BA programu FLL, na ktorý je váš tím Tím 1 registrovaný');
    expect(text).toContain('\nZmena dátumu');
    expect(text).toContain('https://tms.example.com/event/1');
  });

  it('emailEventChangedToCoach bez textu zmeny obsahuje úvod a odkaz', async () => {
    emailEventChangedToCoach({
      emails: ['coach@example.com'],
      eventName: 'Turnaj BA',
      programName: 'FLL',
      teamName: 'Tím 1',
      eventUrl: 'https://tms.example.com/event/1',
    });
    await flush();
    const text = msgFromTemplate.mock.calls[0][1];
    expect(text).toContain('Turnaj Turnaj BA');
    expect(text).toContain('https://tms.example.com/event/1');
  });

  it('chyba šablóny alebo odoslania sa iba zaloguje (žiadny unhandled rejection)', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      msgFromTemplate.mockRejectedValueOnce(new Error('chýbajú nastavenia'));
      emailMessage({ to: 'a@example.com', subject: 's', title: 't', text: 'x' });
      sendEmail.mockRejectedValueOnce(new Error('SES'));
      emailMessage({ to: 'a@example.com', subject: 's', title: 't', text: 'x' });
      await flush();
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});

describe('e-maily – chýbajúce údaje (#296)', () => {
  const address = { name: 'Škola', street: 'Ulica 1', city: 'BA', zip: '81101' };
  const registration = (note?: string): RegistrationData => ({
    _id: new ObjectId(),
    programId: new ObjectId(),
    eventId: new ObjectId(),
    teamId: new ObjectId(),
    billTo: address,
    shipTo: address,
    createdOn: new Date(),
    createdBy: new ObjectId(),
    type: 'NORMAL',
    teamsImpacted: 1,
    setCount: 1,
    foodOrder: {
      _id: new ObjectId(),
      createdOn: new Date(),
      billTo: address,
      note,
      items: [
        {
          _id: new ObjectId(),
          productId: new ObjectId(),
          name: 'Obed',
          quantity: 2,
          unitPrice: 4,
          price: 8,
        },
      ],
    },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    getAppSettings.mockResolvedValue({ sysEmail: 'admin@example.com' });
    teamById.mockReturnValue({ name: 'Tím 1' });
    eventById.mockReturnValue({ name: 'Turnaj BA', managersIds: [] });
    userFind.mockReturnValue([{ username: 'manager@example.com' }]);
  });

  it('objednávka stravy bez poznámky neobsahuje „undefined“', async () => {
    await emailFoodOrderUpdated(registration(), 'coach@example.com');
    await flush();
    const text = msgFromTemplate.mock.calls[0][1];
    expect(text).toContain('Obed');
    expect(text).not.toContain('undefined');
    expect(text).not.toContain('Poznámka');
    expect(sendEmail).toHaveBeenCalledTimes(2); // admin a správca turnaja
  });

  it('objednávka stravy s poznámkou ju obsahuje', async () => {
    await emailFoodOrderUpdated(registration('bez lepku'), 'coach@example.com');
    await flush();
    expect(msgFromTemplate.mock.calls[0][1]).toContain('\n\nPoznámka: bez lepku');
  });

  it('neexistujúci tím alebo registrácia bez turnaja skončí zrozumiteľnou chybou', async () => {
    teamById.mockReturnValueOnce(null);
    await expect(emailFoodOrderUpdated(registration(), 'x')).rejects.toThrow(/tím .* neexistuje/);
    await expect(emailFoodOrderUpdated({ ...registration(), eventId: null }, 'x')).rejects.toThrow(
      'turnaj (bez ID) neexistuje',
    );
  });

  it('bez systémovej adresy v nastaveniach sa e-mail adminovi neposiela', async () => {
    getAppSettings.mockResolvedValue({});
    emailUserSignupToAdmin('novy@example.com');
    await flush();
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
