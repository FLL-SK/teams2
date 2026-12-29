import { once } from 'node:events';
import { createServer, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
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

// Regresia #299: chyba axios sa zalogovala celá – aj s API kľúčom a telom požiadavky
describe('InvoicingAPISuperfaktura – API kľúč nie je v logoch (#299)', () => {
  let server: Server;
  let output: string;

  beforeEach(async () => {
    server = createServer((_req, res) => {
      res.statusCode = 500;
      res.end('{}');
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    vi.stubEnv('SF_API_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    vi.stubEnv('SF_AUTH_API_KEY', 'tajny-kluc');
    output = '';
    const write = (chunk: string | Uint8Array) => {
      output += String(chunk);
      return true;
    };
    vi.spyOn(process.stdout, 'write').mockImplementation(write);
    vi.spyOn(process.stderr, 'write').mockImplementation(write);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    server.close();
  });

  it.each(['json', ''])('LOG_FORMAT=%s', async (logFormat) => {
    vi.stubEnv('LOG_FORMAT', logFormat);
    const api = new InvoicingAPISuperfaktura();
    await api.postInvoice({ Client: { name: 'osobne-udaje' } });
    await api.emailInvoice({ id: '1', to: 'osobne-udaje@test.sk', subject: 'x' });

    expect(output).not.toContain('tajny-kluc');
    expect(output).not.toContain('osobne-udaje');
    expect(output).toContain('Error posting invoice to Superfaktura');
    expect(output).toContain('Error sending invoice PDF via Superfaktura');
    expect(output).toContain('status=500');
  });
});
