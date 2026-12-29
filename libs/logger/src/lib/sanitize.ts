/** kľúče, ktorých hodnota nesmie skončiť v logu */
const SECRET_KEYS =
  'password|secret|secret_key|api_?key|secretAccessKey|accessKeyId|access_token|token|' +
  'X-Amz-Signature|X-Amz-Credential|X-Amz-Security-Token';

const MASKS: [RegExp, string][] = [
  // query string / telo formulára: apikey=…, token=…, X-Amz-Signature=…
  [new RegExp(`(\\b(?:${SECRET_KEYS})=)[^&\\s'"\`,)]+`, 'gi'), '$1***'],
  // výpis objektu alebo JSON: password: '…', "secret":"…"
  [
    new RegExp(`(\\b(?:${SECRET_KEYS})\\\\?['"]?\\s*:\\s*\\\\?(['"]))[^'"]+(?=['"])`, 'gi'),
    '$1***',
  ],
  // hlavička Authorization (SuperFaktúra: `SFAPI email=…&apikey=…`)
  [/(\bauthorization\\?['"]?\s*:\s*\\?['"]?)[^'"\r\n]+/gi, '$1***'],
  [/(\bBearer\s+)[\w.~+/=-]+/gi, '$1***'],
  // JWT kdekoľvek v texte (prihlásenie, odkaz na reset hesla)
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '***'],
  // heslo v URI: mongodb://user:heslo@host
  [/(\b[a-z][a-z0-9+.-]*:\/\/[^:/@\s]+):[^@/\s]+@/gi, '$1:***@'],
];

/** Zamaskuje tajomstvá v hotovom texte záznamu – posledná poistka pred zápisom do logu (#299). */
export function maskSecrets(text: string): string {
  return MASKS.reduce((t, [pattern, replacement]) => t.replace(pattern, replacement), text);
}

interface HttpClientError extends Error {
  isAxiosError: true;
  code?: string;
  config?: { method?: string; url?: string };
  response?: { status?: number };
}

function isHttpClientError(e: unknown): e is HttpClientError {
  return e instanceof Error && (e as Partial<HttpClientError>).isAxiosError === true;
}

/**
 * Chyba axios obsahuje celú požiadavku – hlavičky s API kľúčom aj telo s osobnými údajmi (#299).
 * Do logu patrí iba to, čo treba na nájdenie príčiny.
 */
function safeHttpClientError(e: HttpClientError): Error {
  const status = e.response?.status;
  const url = e.config?.url?.split('?')[0];
  const details = [e.code, status && `status=${status}`, e.config?.method?.toUpperCase(), url];
  const message = [e.message, ...details].filter(Boolean).join(' ');
  const frames = (e.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  return plainError(e.name, message, [`${e.name}: ${message}`, ...frames].join('\n'));
}

/** chyba iba s textom a stackom, bez vlastných polí pôvodnej chyby */
function plainError(name: string, message: string, stack?: string, cause?: Error): Error {
  const error = new Error(message, cause && { cause });
  Object.defineProperty(error, 'name', { value: name, enumerable: false });
  error.stack = stack;
  return error;
}

/** Nahradí v argumentoch logu chyby, ktoré so sebou nesú tajomstvá. */
export function sanitizeLogArg(arg: unknown): unknown {
  if (isHttpClientError(arg)) {
    return safeHttpClientError(arg);
  }
  if (arg instanceof Error && isHttpClientError(arg.cause)) {
    return plainError(arg.name, arg.message, arg.stack, safeHttpClientError(arg.cause));
  }
  return arg;
}
