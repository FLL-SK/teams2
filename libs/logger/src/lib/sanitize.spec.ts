import { inspect } from 'node:util';
import { maskSecrets, sanitizeLogArg } from './sanitize';

/** napodobnenie AxiosError – chyba nesie celú požiadavku vrátane hlavičiek a tela */
function httpError() {
  return Object.assign(new Error('Request failed'), {
    name: 'AxiosError',
    isAxiosError: true,
    code: 'ERR_BAD_RESPONSE',
    config: {
      method: 'post',
      url: 'https://sf.test/invoices/create?hash=tajny-hash',
      headers: { Authorization: 'SFAPI email=a@b.sk&apikey=tajny-kluc' },
      data: 'data={"Client":{"name":"Osobné údaje"}}',
    },
    response: { status: 502 },
  });
}

describe('maskSecrets (#299)', () => {
  it.each([
    [
      'query string',
      '/payment-cb?invoice_id=1&secret_key=TAJNE',
      '/payment-cb?invoice_id=1&secret_key=***',
    ],
    [
      'podpísaná S3 URL',
      'https://s3/x?X-Amz-Signature=TAJNE&a=1',
      'https://s3/x?X-Amz-Signature=***&a=1',
    ],
    [
      'výpis objektu',
      "{ username: 'jan', password: 'TAJNE' }",
      "{ username: 'jan', password: '***' }",
    ],
    ['JSON', '{"secret":"TAJNE","a":1}', '{"secret":"***","a":1}'],
    ['hlavička', "Authorization: 'SFAPI email=x&apikey=TAJNE'", "Authorization: '***'"],
    ['bearer', 'hlavička Bearer TAJNE.abc', 'hlavička Bearer ***'],
    ['JWT', 'odkaz /reset/eyJhbGci.eyJzdWIi.TAJNE koniec', 'odkaz /reset/*** koniec'],
    ['URI', 'mongodb://user:TAJNE@host/db', 'mongodb://user:***@host/db'],
  ])('%s', (_name, input, expected) => {
    expect(maskSecrets(input)).toBe(expected);
  });

  it('bežný text nemení', () => {
    const text = 'Registering team 65f1 to event 65f2, user jan@test.sk, http://localhost:4200/a';
    expect(maskSecrets(text)).toBe(text);
  });
});

describe('sanitizeLogArg (#299)', () => {
  it('z chyby axios ostane správa, kód, stav a URL bez query', () => {
    const text = inspect(sanitizeLogArg(httpError()), { depth: 10, showHidden: true });
    expect(text).toContain(
      'Request failed ERR_BAD_RESPONSE status=502 POST https://sf.test/invoices/create',
    );
    expect(text).toContain('sanitize.spec.ts'); // stack ostal
    expect(text).not.toMatch(/tajny|Osobné/);
  });

  it('chybu axios vyčistí aj v `cause`', () => {
    const safe = sanitizeLogArg(new Error('Faktúra zlyhala', { cause: httpError() }));
    const text = inspect(safe, { depth: 10, showHidden: true });
    expect(text).toContain('Faktúra zlyhala');
    expect(text).toContain('status=502');
    expect(text).not.toMatch(/tajny|Osobné/);
  });

  it('ostatné hodnoty vráti bez zmeny', () => {
    const e = new Error('x');
    const o = { a: 1 };
    expect(sanitizeLogArg(e)).toBe(e);
    expect(sanitizeLogArg(o)).toBe(o);
    expect(sanitizeLogArg(null)).toBeNull();
  });
});
