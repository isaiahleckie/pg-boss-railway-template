# pg-boss Railway Starter

A minimal, single-service deployment for Railway that runs:

1. a [pg-boss](https://github.com/timgit/pg-boss) worker with one example queue, and
2. the official [@pg-boss/dashboard](https://pgboss.io/dashboard) behind HTTP basic auth.

It is deliberately tiny: plain ESM JavaScript, no framework, no build step, no
TypeScript, no extra HTTP server, no logging library, no ORM. Only the two npm
packages (`pg-boss` and `@pg-boss/dashboard`) plus the worker entrypoint.

> **This repo is an unofficial deployment starter.** It is not affiliated with
> the pg-boss maintainers. pg-boss and its dashboard are created and maintained
> by **timgit** and contributors.
>
> - Repo: <https://github.com/timgit/pg-boss>
> - Docs: <https://pgboss.io>
> - Dashboard docs: <https://pgboss.io/dashboard>
>
> This starter does not fork or vendor any of their source code; it only depends
> on the published npm packages.

## Deploy on Railway

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.com/deploy/haqhQq)

Click the button above. It provisions a **Postgres** service and one **app** service, and
connects the app to Postgres's private-network URL via `DATABASE_URL`.

A `railway.json` forces the `DOCKERFILE` builder (so the pinned Node version and
`NODE_OPTIONS` in the Dockerfile are honored) and sets the start command to
`node src/index.js`. On boot the app:

1. migrates the pg-boss schema,
2. creates the `example` queue, registers a worker, and schedules a recurring
   job every 5 minutes,
3. spawns the official dashboard on Railway's injected `PORT`.

## Environment variables

| Variable                         | Source on Railway                                            | Notes                                                                                                   |
| -------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                   | reference to the Postgres service's private-network URL      | **required**; the app exits with a clear message if missing                                             |
| `PGBOSS_DASHBOARD_AUTH_USERNAME` | template variable, default `admin`                           | must be set together with the password                                                                  |
| `PGBOSS_DASHBOARD_AUTH_PASSWORD` | generated secret in the template                             | never hardcode; **required**                                                                            |
| `PGBOSS_SCHEMA`                  | default `pgboss`                                             | optional; only needed to override the schema name                                                       |
| `PGBOSS_DASHBOARD_SITE_URL`      | template variable, e.g. `https://${{RAILWAY_PUBLIC_DOMAIN}}` | optional; the browser-facing HTTPS origin behind Railway's proxy                                        |
| `PGBOSS_LOG_JOB_PAYLOADS`        | unset                                                        | optional; set to `true` to log full job payloads (off by default — payloads may contain sensitive data) |

`PORT` is injected by Railway and not set by you: the dashboard listens on it
behind Railway's proxy (so the public URL needs no explicit port). If you run
locally without `PORT`, the dashboard falls back to port 3000.

Railway terminates HTTPS at its proxy, so the dashboard must know the public
origin the browser uses. In the template's variable settings, set:

```
PGBOSS_DASHBOARD_SITE_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}
```

`RAILWAY_PUBLIC_DOMAIN` resolves to the service's Railway-generated
`*.up.railway.app` hostname (no scheme), so the `https://` prefix is required.
It only resolves if the app service has a public domain — generate one in the
service's Networking settings. It does not reflect a custom domain: if you add
one, update the variable to your own origin (for example,
`https://jobs.example.com`).

As a fallback for manual deploys that skip the variable, the app sets
`PGBOSS_DASHBOARD_SITE_URL` to `https://$RAILWAY_PUBLIC_DOMAIN` for the
dashboard child process when no explicit value is provided. An explicit
variable always takes precedence.

The dashboard is **internet-facing** on Railway, so basic auth is required. If
only one of the two auth variables is set, the app exits with a readable error
(the dashboard itself also refuses to start with only one).

On Railway, `DATABASE_URL` is the Postgres service's private-network URL, so
traffic stays inside the provider's network. If you deploy this starter
elsewhere (or point it at a public Postgres), append `?sslmode=require` to
`DATABASE_URL` so connections are encrypted — the app warns at startup when TLS
is not requested and Railway is not detected.

## Local testing

The included `docker-compose.yml` is for **local testing only** (Railway does not
use it). It starts Postgres 17 and the app, and maps the dashboard's port 3000
to `http://localhost:3000`.

> ** Local testing only — never deploy this compose file.** It uses publicly
> documented default credentials (`pgboss` / `pgboss` for Postgres, `admin` /
> `admin` for the dashboard) and is not hardened for public exposure. Ports are
> bound to loopback only, but if you run it on a cloud VM or forward ports, the
> database and dashboard become reachable with known credentials.

```bash
# Optional: override the default credentials via a local .env file
cp .env.example .env   # then edit the values

docker compose up --build
```

Open <http://localhost:3000> and log in with the dashboard credentials (default
`admin` / `admin` unless overridden in `.env`). You should see the `example`
queue with the scheduled recurring job.

Postgres data is persisted in a named volume (`pgdata`), so job history survives
`docker compose down` (use `docker compose down -v` to reset it).

## How it's wired

```
Railway app service (node src/index.js)
├── PgBoss worker (pool max: 3, persistWarnings: true)
│   ├── createQueue('example')
│   ├── work('example', handler)     # handlers receive an array of jobs
│   └── schedule('example', '*/5 * * * *', ...)
└── spawn(node, @pg-boss/dashboard/build/server.js)  # listens on PORT
```

`boss.start()` must resolve before the dashboard starts, because the dashboard
needs the pg-boss schema to already exist. The dashboard runs as a child process
(`stdio: 'inherit'`, `env: process.env`). On `SIGTERM`/`SIGINT` the app kills the
dashboard child, calls `boss.stop({ graceful: true })`, then exits. If the
dashboard child exits unexpectedly, the whole process exits so Railway restarts
it.

## License

MIT. This license covers **only the starter's own code** (the entrypoint and
config files). `pg-boss` and `@pg-boss/dashboard` are also MIT licensed, but they
are installed as dependencies, not copied into this repository.
