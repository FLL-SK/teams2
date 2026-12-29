/**
 * Z výstupu `tsc --pretty false` ponechá iba chyby v uvedených súboroch (aj s pokračovacími riadkami)
 * a chyby bez súboru (napr. chybná konfigurácia). Dočasné, kým celý server nemá `strict` (#296) –
 * `tsc` kontroluje aj importované súbory, ktoré striktné ešte nie sú.
 * @param {string} output výstup tsc
 * @param {string[]} files cesty súborov v rovnakom tvare, v akom ich vypisuje tsc
 * @returns {string[]} chyby, každá ako jeden (aj viacriadkový) reťazec
 */
export function filterStrictErrors(output, files) {
  const allowed = new Set(files);
  const errors = [];
  let keep = false;
  for (const line of output.split(/\r?\n/)) {
    if (!line) continue;
    if (/^\s/.test(line)) {
      if (keep) errors[errors.length - 1] += `\n${line}`;
      continue;
    }
    const file = /^(.+?)\(\d+,\d+\): error TS\d+:/.exec(line)?.[1];
    keep = file === undefined || allowed.has(file);
    if (keep) errors.push(line);
  }
  return errors;
}
