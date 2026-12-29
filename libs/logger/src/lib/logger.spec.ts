import debugLib from 'debug';
import { DEFAULT_LOG_NAMESPACES, enabledNamespaces, logger } from './logger';

describe('logger', () => {
  it('vráti funkcie pre všetky úrovne', () => {
    const log = logger('test');
    for (const level of ['debug', 'info', 'warn', 'error', 'fatal'] as const) {
      expect(typeof log[level]).toBe('function');
    }
    expect(log.extend('sub').debug.namespace).toBe('test:sub');
  });

  it('info/warning/error sú zapnuté vždy, debug iba podľa DEBUG', () => {
    expect(debugLib.enabled('info:x')).toBe(true);
    expect(debugLib.enabled('error:x')).toBe(true);
    expect(debugLib.enabled('warning:x')).toBe(true);
  });
});

describe('enabledNamespaces (#293)', () => {
  it('bez DEBUG – iba predvolené úrovne', () => {
    expect(enabledNamespaces(undefined)).toBe(DEFAULT_LOG_NAMESPACES.join(','));
    expect(enabledNamespaces('')).toBe(DEFAULT_LOG_NAMESPACES.join(','));
  });

  it('menné priestory z DEBUG sa pridajú k predvoleným (nie sú prepísané)', () => {
    expect(enabledNamespaces('DS:*')).toBe('DS:*,info:*,error:*,warning:*');
    expect(enabledNamespaces('DS:*, auth:*')).toBe('DS:*,auth:*,info:*,error:*,warning:*');
  });

  it('opakované zavolanie (DEBUG už obsahuje predvolené) nič nezdvojí', () => {
    const once = enabledNamespaces('DS:*');
    expect(enabledNamespaces(once)).toBe(once);
  });

  it('s DEBUG=DS:* sa debug logy datasources zapnú', () => {
    debugLib.enable(enabledNamespaces('DS:*'));
    try {
      expect(debugLib.enabled('DS:User')).toBe(true);
      expect(debugLib.enabled('info:x')).toBe(true);
      expect(debugLib.enabled('iny:modul')).toBe(false);
    } finally {
      debugLib.enable(enabledNamespaces(undefined));
    }
  });
});

describe('výstup (#299)', () => {
  const capture = (stream: 'stdout' | 'stderr') => {
    const lines: string[] = [];
    vi.spyOn(process[stream], 'write').mockImplementation((line) => {
      lines.push(String(line));
      return true;
    });
    return lines;
  };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('LOG_FORMAT=json – jeden záznam je jeden riadok JSON na stdout', () => {
    vi.stubEnv('LOG_FORMAT', 'json');
    const out = capture('stdout');
    logger('DS')
      .extend('Team')
      .info('Created %s\nid=%d %o', 'Tím', 5, { a: { b: 1 } });

    expect(out).toHaveLength(1);
    expect(out[0].trimEnd()).not.toContain('\n');
    const record = JSON.parse(out[0]);
    expect(record).toEqual({
      time: expect.any(String),
      level: 'info',
      module: 'DS:Team',
      msg: 'Created Tím\nid=5 { a: { b: 1 } }',
    });
    expect(new Date(record.time).toISOString()).toBe(record.time);
  });

  it.each(['info', 'warn', 'error', 'fatal'] as const)('zapíše úroveň %s', (level) => {
    vi.stubEnv('LOG_FORMAT', 'json');
    const out = capture('stdout');
    logger('x')[level]('správa');
    expect(JSON.parse(out[0]).level).toBe(level);
  });

  it('debug logy sa bez DEBUG nezapisujú', () => {
    vi.stubEnv('LOG_FORMAT', 'json');
    const out = capture('stdout');
    logger('x').debug('nič');
    expect(out).toEqual([]);
  });

  it('chyba má správu v msg a stack vrátane príčiny vo vlastnom poli', () => {
    vi.stubEnv('LOG_FORMAT', 'json');
    const out = capture('stdout');
    logger('x').error('zlyhalo', new Error('vonkajšia', { cause: new Error('príčina') }));
    const record = JSON.parse(out[0]);
    expect(record.msg).toBe('zlyhalo Error: vonkajšia');
    expect(record.stack).toContain('logger.spec.ts');
    expect(record.stack).toContain('Caused by: Error: príčina');
  });

  it('dlhý záznam skráti, aby ho Docker nerozdelil', () => {
    vi.stubEnv('LOG_FORMAT', 'json');
    const out = capture('stdout');
    logger('x').info('%s', 'a'.repeat(50_000));
    expect(out[0].length).toBeLessThan(16_000);
    expect(JSON.parse(out[0]).msg).toContain('skrátené');
  });

  it.each([
    ['json', 'stdout'],
    ['', 'stderr'],
  ] as const)('maskuje tajomstvá (LOG_FORMAT=%s, %s)', (logFormat, stream) => {
    vi.stubEnv('LOG_FORMAT', logFormat);
    const out = capture(stream);
    logger('x').info('url=%s %o', '/a?token=tajne-1', { password: 'tajne-2' });
    expect(out.join('')).toContain('token=***');
    expect(out.join('')).not.toContain('tajne');
  });
});
