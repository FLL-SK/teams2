# Logy servera v Grafana Cloud

Server v produkcii vypisuje logy ako JSON (`LOG_FORMAT=json`, jeden záznam = jeden riadok). Kontajner `alloy` ([Grafana Alloy](https://grafana.com/docs/alloy/latest/)) ich číta z Dockeru a posiela do Loki v Grafana Cloud. Server o Grafane nevie, jej výpadok ho neovplyvní.

Všetko je v `docker-compose.yaml` vrátane konfigurácie Alloy (sekcia `configs`, potrebuje Docker Compose aspoň 2.23.1).

## Nastavenie

V `.env` na produkčnom serveri:

| Premenná                      | Hodnota                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------ |
| `GRAFANA_CLOUD_LOKI_URL`      | celá adresa na zápis, napr. `https://logs-prod-….grafana.net/loki/api/v1/push` |
| `GRAFANA_CLOUD_LOKI_USERNAME` | číselné ID používateľa Loki                                                    |
| `GRAFANA_CLOUD_LOKI_PASSWORD` | token s právom **iba na zápis logov** (`logs:write`)                           |

Adresa musí končiť na `/loki/api/v1/push` – Grafana Cloud ju na niektorých miestach zobrazuje bez tejto cesty.

## Čo sa odosiela

- Iba kontajnery so štítkom `sk.fll.logs=grafana-cloud`, teda `server`. Logy klienta (nginx) sa neposielajú, URL v nich môžu obsahovať tokeny.
- Štítky Loki: `service_name="tms-server"`, `env` (hodnota `NODE_ENV`) a `level` (`debug`, `info`, `warn`, `error`, `fatal`).
- Ostatné polia sú v JSON zázname: `time`, `module`, `msg`, pri chybe `stack`.
- V logoch sú e-maily používateľov (napr. prihlásenie), Grafana Cloud je teda sprostredkovateľ osobných údajov.

## Prezeranie

V Grafane **Explore → zdroj údajov Loki** alebo **Drilldown → Logs**:

```logql
# všetky chyby
{service_name="tms-server", level=~"error|fatal"} | json | line_format "{{.module}}: {{.msg}}"

# jeden modul, napr. fakturácia
{service_name="tms-server"} | json | module=~"IAPI:SF.*"

# HTTP požiadavky so stavom 5xx
{service_name="tms-server"} | json | module="http" | msg=~"\\S+ \\S+ 5\\d\\d .*"

# text kdekoľvek v zázname
{service_name="tms-server"} |= "Registering team"
```

## Upozornenie na chyby

**Alerting → Alert rules → New alert rule**, zdroj údajov Loki:

```logql
sum(count_over_time({service_name="tms-server", level=~"error|fatal"}[5m]))
```

Podmienka „je nad 0“, vyhodnocovanie každých 5 minút, stav bez údajov (_No data_) nastaviť na _Normal_. V **Contact points** nastav e-mail.

## Keď logy neprichádzajú

Na produkčnom serveri:

```bash
docker logs --tail 50 flltms-alloy-1
```

- `401` – nesprávny používateľ alebo token,
- `404` – adresa bez `/loki/api/v1/push`,
- `403` – token nemá právo `logs:write`.

Alloy má prístup k Docker socketu, teda prakticky práva správcu servera. Verziu obrazu preto meň iba vedome a do konfigurácie nepridávaj nič, čo netreba.
