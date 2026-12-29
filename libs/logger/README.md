# @teams2/logger

Logovanie servera nad knižnicou `debug`: `logger(modul)` s úrovňami debug/info/warn/error/fatal. Info, warning a error sa logujú vždy, debug podľa premennej `DEBUG` (napr. `DEBUG=DS:*`).

- **Formát:** predvolene čitateľný text na stderr. S `LOG_FORMAT=json` (produkcia) je každý záznam jeden riadok JSON na stdout: `time`, `level`, `module`, `msg` a pri chybe `stack`.
- **Tajomstvá:** z chýb axios sa zapíše iba správa, kód, stav a URL bez query; heslá, tokeny a API kľúče sa v texte záznamu nahradia `***` (`sanitize.ts`). Je to poistka – tajomstvá ani obsah e-mailov do logu neposielaj.
- Knižnica používa `node:util`, v klientovi ju nepoužívaj.

Import cez alias `@teams2/logger` (`tsconfig.base.json`).

## Testy

```bash
pnpm test --project logger
```
