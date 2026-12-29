import { ObjectId } from 'mongodb';
import { ApolloContext } from '../apollo/apollo-context';
import { UserGuard } from '../utils/user-guard';
import { createRegistrationInvoice, emailRegistrationInvoice } from './registration-invoice';

const { postInvoice, emailInvoice, findById } = vi.hoisted(() => ({
  postInvoice: vi.fn(),
  emailInvoice: vi.fn(),
  findById: vi.fn(),
}));

vi.mock('../utils/mailer', () => ({ sendEmail: vi.fn(async () => undefined) }));
vi.mock('./invoicingAPI-superfaktura', () => ({
  InvoicingAPISuperfaktura: class {
    constructInvoice = vi.fn(() => ({}));
    postInvoice = postInvoice;
    emailInvoice = emailInvoice;
  },
}));
vi.mock('../models', async (importOriginal) => {
  const original = await importOriginal<typeof import('../models')>();
  return { ...original, registrationRepository: { findById } };
});

const coachCtx = () =>
  ({
    user: { _id: new ObjectId() },
    userGuard: new UserGuard({ _id: new ObjectId(), username: 'coach@example.com' } as never),
  }) as unknown as ApolloContext;

// Regresia #280: faktúra sa odoslala do SuperFaktúry skôr, než sa overilo oprávnenie
describe('fakturácia registrácie – oprávnenia (#280)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('createRegistrationInvoice odmietne neadmina bez volania SuperFaktúry a DB', async () => {
    await expect(createRegistrationInvoice(new ObjectId(), coachCtx())).rejects.toThrow(
      /Not authorized/,
    );
    expect(postInvoice).not.toHaveBeenCalled();
    expect(findById).not.toHaveBeenCalled();
  });

  it('emailRegistrationInvoice odmietne neadmina bez odoslania e-mailu', async () => {
    await expect(emailRegistrationInvoice(new ObjectId(), coachCtx())).rejects.toThrow(
      /Not authorized/,
    );
    expect(emailInvoice).not.toHaveBeenCalled();
    expect(findById).not.toHaveBeenCalled();
  });
});

describe('fakturácia registrácie – chýbajúce údaje (#296)', () => {
  const adminCtx = () => {
    const user = { _id: new ObjectId(), username: 'admin@example.com', isAdmin: true };
    return { user, userGuard: new UserGuard(user as never) } as unknown as ApolloContext;
  };
  const found = (doc: unknown) =>
    findById.mockReturnValue({ lean: () => ({ exec: async () => doc }) });

  beforeEach(() => vi.clearAllMocks());

  it('neexistujúca registrácia vráti chybu v payloade', async () => {
    found(null);
    const expected = { errors: [{ code: 'registration_not_found' }] };
    expect(await emailRegistrationInvoice(new ObjectId(), adminCtx())).toEqual(expected);
  });

  it('registráciu bez vystavenej faktúry neposiela do SuperFaktúry', async () => {
    found({ _id: new ObjectId(), teamId: new ObjectId(), billTo: {} });
    expect(await emailRegistrationInvoice(new ObjectId(), adminCtx())).toEqual({
      errors: [{ code: 'registration_invoice_not_found' }],
    });
    expect(emailInvoice).not.toHaveBeenCalled();
  });
});
