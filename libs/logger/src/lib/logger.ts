import debugLib from 'debug';
import { format, formatWithOptions } from 'node:util';
import { maskSecrets, sanitizeLogArg } from './sanitize';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface LogFn {
  /** formátovanie ako `debug`: `log.info('Created team %s', name)` */
  (formatter: unknown, ...args: unknown[]): void;
  readonly namespace: string;
}

export interface Logger extends Record<LogLevel, LogFn> {
  extend(sub: string): Logger;
}

/** predpona menného priestoru `debug` podľa úrovne; debug logy sú pod samotným názvom modulu */
const LEVEL_PREFIX: Record<LogLevel, string> = {
  debug: '',
  info: 'info:',
  warn: 'warning:',
  error: 'error:',
  fatal: 'error:',
};

/**
 * Docker delí riadky dlhšie ako 16 KB na viac záznamov a rozdelený JSON by sa nedal spracovať.
 */
const MAX_TEXT_LENGTH = 6000;

function truncate(text: string): string {
  return text.length > MAX_TEXT_LENGTH
    ? `${text.slice(0, MAX_TEXT_LENGTH)}… (skrátené, ${text.length} znakov)`
    : text;
}

/** číta sa pri každom zázname – `.env` sa načíta až po importe tohto modulu */
const isJsonFormat = () => process.env.LOG_FORMAT === 'json';

function errorStack(e: Error): string {
  const stack = e.stack ?? `${e.name}: ${e.message}`;
  return e.cause instanceof Error ? `${stack}\nCaused by: ${errorStack(e.cause)}` : stack;
}

/** Jeden záznam ako jeden riadok JSON – číta ho Grafana Alloy a posiela do Grafana Cloud (#299). */
export function formatJsonRecord(level: LogLevel, module: string, args: unknown[]): string {
  const error = args.find((a) => a instanceof Error);
  // chyba je v správe iba ako text, stack má vlastné pole
  const [first, ...rest] = args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : a));
  // `%o` v Node vypisuje aj skryté vlastnosti, `debug` nie
  const formatter =
    typeof first === 'string'
      ? first.replace(/%([%o])/g, (m, c: string) => (c === 'o' ? '%O' : m))
      : first;
  const msg = formatWithOptions(
    { breakLength: Infinity, compact: true, depth: 4 },
    formatter,
    ...rest,
  );

  return JSON.stringify({
    time: new Date().toISOString(),
    level,
    module,
    msg: truncate(maskSecrets(msg)),
    ...(error && { stack: truncate(maskSecrets(errorStack(error))) }),
  });
}

function createLogFn(level: LogLevel, module: string): LogFn {
  const instance = debugLib(LEVEL_PREFIX[level] + module);
  instance.log = (...args: unknown[]) => {
    process.stderr.write(maskSecrets(format(...args)) + '\n');
  };

  const write = (...args: unknown[]) => {
    if (!instance.enabled) {
      return;
    }
    const safeArgs = args.map(sanitizeLogArg);
    if (isJsonFormat()) {
      process.stdout.write(formatJsonRecord(level, module, safeArgs) + '\n');
    } else {
      const [formatter, ...rest] = safeArgs;
      instance(formatter, ...rest);
    }
  };
  return Object.assign(write, { namespace: instance.namespace });
}

export function logger(module: string): Logger {
  return {
    debug: createLogFn('debug', module),
    info: createLogFn('info', module),
    warn: createLogFn('warn', module),
    error: createLogFn('error', module),
    fatal: createLogFn('fatal', module),
    extend: (sub: string) => logger(`${module}:${sub}`),
  };
}

/** úrovne, ktoré sa logujú vždy */
export const DEFAULT_LOG_NAMESPACES = ['info:*', 'error:*', 'warning:*'];

/**
 * Menné priestory pre `debug`: vždy info/warning/error a k nim tie z premennej `DEBUG`
 * (napr. `DEBUG=DS:*` zapne debug logy datasources). Predtým `enable()` premennú `DEBUG`
 * prepísal a debug logy sa nedali zapnúť (#293).
 */
export function enabledNamespaces(envDebug: string | undefined): string {
  const fromEnv = (envDebug ?? '')
    .split(/[\s,]+/)
    .filter((ns) => ns && !DEFAULT_LOG_NAMESPACES.includes(ns));
  return [...fromEnv, ...DEFAULT_LOG_NAMESPACES].join(',');
}

debugLib.enable(enabledNamespaces(process.env.DEBUG));
