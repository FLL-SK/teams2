/** Povinný výsledok (`!` v schéme): chýbajúci záznam nahlási zrozumiteľne, nie ako chybu schémy. #296 */
export async function orNotFound<T>(
  result: T | null | undefined | Promise<T | null | undefined>,
  message: string,
): Promise<T> {
  const value = await result;
  if (value === null || value === undefined) {
    throw new Error(message);
  }
  return value;
}
