/**
 * Objekt, ktorý vytvára mapper: musí vymenovať všetky polia GraphQL typu (aby sa na nové pole
 * nezabudlo), nepovinné polia však môžu mať hodnotu `undefined`. #296
 */
export type MapperOutput<T> = { [K in Exclude<keyof T, '__typename'>]: T[K] };

/**
 * Hodnota povinného poľa, ktoré mapper nepozná a pri každom dotaze ho doplní resolver poľa
 * (`typeResolver`, napr. `Registration.team`). Za behu je to `null`. #296
 */
export function resolvedByField<T>(): T {
  return null as T;
}
