import { ArrayOfArraysOfAny } from './def-aoa';

// RFC 4180: hodnoty s čiarkou, úvodzovkami alebo zalomením riadku patria do úvodzoviek (#300)
const escapeCsv = (value: string | number | Date): string => {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function saveCsv(aoa: ArrayOfArraysOfAny, filename: string): void {
  const csv = aoa.map((row) => row.map(escapeCsv).join(',')).join('\n');

  const link = document.createElement('a');
  // encodeURIComponent, nie encodeURI – znak # by inak ukončil dáta v data: URI (#300)
  link.setAttribute('href', 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv));
  link.setAttribute('download', filename);

  document.body.appendChild(link); // Required for FF

  link.click();
}
