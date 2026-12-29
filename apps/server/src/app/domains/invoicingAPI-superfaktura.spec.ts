import axios, { AxiosError, AxiosResponse } from 'axios';
import { InvoicingAPISuperfaktura } from './invoicingAPI-superfaktura';

describe('InvoicingAPISuperfaktura.postInvoice – chyby (#296)', () => {
  const failWith = (status: number, data: unknown) =>
    vi.spyOn(axios, 'post').mockRejectedValue(
      new AxiosError('failed', undefined, undefined, undefined, {
        status,
        data,
      } as AxiosResponse),
    );
  const post = () => new InvoicingAPISuperfaktura().postInvoice({});

  afterEach(() => vi.restoreAllMocks());

  it('vráti správu zo SuperFaktúry', async () => {
    failWith(400, { error_message: 'Chýba IČO' });
    expect(await post()).toEqual({ status: 'error', error: 'Chýba IČO' });
  });

  it('odpoveď bez správy (napr. HTML z proxy) ohlási stavovým kódom', async () => {
    failWith(502, '<html></html>');
    expect(await post()).toEqual({ status: 'error', error: 'HTTP 502' });
  });

  it('výpadok siete skončí všeobecnou chybou', async () => {
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('ECONNREFUSED'));
    expect(await post()).toMatchObject({
      status: 'error',
      error: expect.stringMatching(/unknown/),
    });
  });
});
