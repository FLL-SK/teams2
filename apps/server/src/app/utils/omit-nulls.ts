/**
 * Vynechá z úpravy polia, ktoré sú v zázname povinné, ale klient v nich poslal `null` (vstupy GraphQL
 * to pri nepovinnom poli dovolia). Update v Mongoose povinnosť nekontroluje, takže by `null` zapísal
 * a záznam by sa už nedal načítať. Nepovinné polia sa nemenia – `null` ich vymaže. #296
 */
export function omitNulls<T extends object, K extends keyof T>(
  input: T,
  ...required: K[]
): Omit<T, K> & { [P in K]?: NonNullable<T[P]> } {
  const out = { ...input };
  for (const key of required) {
    if (out[key] === null) {
      delete out[key];
    }
  }
  return out as Omit<T, K> & { [P in K]?: NonNullable<T[P]> };
}
